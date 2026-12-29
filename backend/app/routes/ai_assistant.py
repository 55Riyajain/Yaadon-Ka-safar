from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.ai_assistant import AIAnswerSource, AIConversation, AIMessage
from app.models.user import User
from app.schemas.ai_assistant import (
    AIChatRequest,
    AIChatResponse,
    AIConversationDetail,
    AIConversationSummary,
    AIMessageItem,
    AISourceItem,
    AIVoiceQuestionResponse,
    AIVoiceResponseRequest,
    FamilyHistorySearchRequest,
    FamilyHistorySearchResponse,
    SuggestedQuestionsResponse,
)
from app.services import sarvam_prism, sarvam_stt, sarvam_translate, sarvam_tts
from app.services.family_rag import (
    UNAVAILABLE_MESSAGE,
    build_graph_context_text,
    generate_suggested_questions,
    group_sources_for_ui,
    retrieve_family_knowledge,
    sync_workspace_knowledge_base,
)
from app.services.story_generator import _sarvam_chat_completion
from app.utils.config import get_settings
from app.utils.dependencies import get_current_user, require_user_family
from app.utils.storage import validate_audio_upload

router = APIRouter(prefix="/api/ai", tags=["Ask Family History AI"])

_PRISM_INTENT_LABELS = {
    "family_relationship": "Family Relationship & Tree",
    "relationship_count": "Family Relationship Count",
    "memory_story": "Saved Memory & Story",
    "photo_search": "Family Photograph Search",
    "timeline_event": "Timeline & Milestone",
    "document_search": "Heirloom Document Search",
}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _derive_conversation_title(question: str) -> str:
    cleaned = " ".join(question.strip().split())
    if len(cleaned) <= 68:
        return cleaned or "New Family History Chat"
    return cleaned[:67].rstrip() + "…"


def _to_source_item(raw: Dict[str, Any]) -> AISourceItem:
    meta = raw.get("metadata") if isinstance(raw.get("metadata"), dict) else {}
    return AISourceItem(
        id=raw.get("id"),
        source_type=str(raw.get("source_type") or "memory"),
        source_id=str(raw.get("source_id") or ""),
        title=str(raw.get("title") or "Family record"),
        excerpt=str(raw.get("excerpt") or ""),
        relevance_score=float(raw.get("relevance_score") or 0.0),
        event_year=raw.get("event_year"),
        language_code=raw.get("language_code"),
        photo_url=raw.get("photo_url") or meta.get("photo_url"),
        member_name=raw.get("member_name") or meta.get("member_name"),
        link_path=raw.get("link_path") or meta.get("link_path"),
        metadata=meta,
    )


def _serialize_message(msg: AIMessage) -> AIMessageItem:
    raw_sources: List[Dict[str, Any]] = []
    for src in msg.sources or []:
        try:
            meta = json.loads(src.metadata_json) if src.metadata_json else {}
        except (json.JSONDecodeError, TypeError):
            meta = {}
        raw_sources.append(
            {
                "id": src.id,
                "source_type": src.source_type,
                "source_id": src.source_id,
                "title": src.title,
                "excerpt": src.excerpt or "",
                "relevance_score": float(src.relevance_score or 0.0),
                "photo_url": meta.get("photo_url"),
                "member_name": meta.get("member_name"),
                "link_path": meta.get("link_path"),
                "event_year": meta.get("event_year"),
                "language_code": meta.get("language_code"),
                "metadata": meta,
            }
        )

    grouped = group_sources_for_ui(raw_sources)
    return AIMessageItem(
        id=msg.id,
        conversation_id=msg.conversation_id,
        role=msg.role,
        content=msg.content,
        language_code=msg.language_code,
        translated_content=msg.translated_content,
        translated_language=msg.translated_language,
        intent=msg.intent,
        grounded=bool(msg.grounded),
        model_name=msg.model_name,
        sources=[_to_source_item(s) for s in raw_sources],
        related_memories=[_to_source_item(s) for s in grouped["related_memories"]],
        related_photos=[_to_source_item(s) for s in grouped["related_photos"]],
        related_members=[_to_source_item(s) for s in grouped["related_members"]],
        related_events=[_to_source_item(s) for s in grouped["related_events"]],
        created_at=msg.created_at,
    )


async def _classify_question_with_prism(
    question: str,
    fallback_intent: str,
    *,
    db: Session,
    user_id: str,
    family_id: str,
) -> str:
    """Use Sarvam Prism (POST /v2/systemone) to route family history questions safely."""
    settings = get_settings()
    if not settings.SARVAM_API_KEY:
        return fallback_intent

    questions_schema = {
        "intent": {
            "type": "choice",
            "instructions": "Select the best family-history retrieval workflow for the user's question.",
            "criteria": {
                "family_relationship": "Questions about who relatives are, grandparents, ancestors, lineage, or relationships.",
                "relationship_count": "Questions asking how many cousins, siblings, members, or records exist.",
                "memory_story": "Questions asking about saved stories, childhood tales, recipes, or spoken transcripts.",
                "photo_search": "Questions asking about photographs, pictures, albums, or who appears in photos.",
                "timeline_event": "Questions about specific years, weddings, birthdays, anniversaries, milestones, or dates.",
                "document_search": "Questions about uploaded documents, letters, certificates, or PDFs.",
            },
        }
    }
    try:
        prism_payload = await sarvam_prism.evaluate_decisions(
            state=question,
            questions=questions_schema,
            db=db,
            user_id=user_id,
            family_id=family_id,
        )
        answers = (
            prism_payload.get("answers")
            or prism_payload.get("decisions")
            or prism_payload.get("results")
            or {}
        ) if isinstance(prism_payload, dict) else {}
        intent_block = answers.get("intent") if isinstance(answers, dict) else None
        choice = None
        if isinstance(intent_block, dict):
            choice = intent_block.get("choice") or intent_block.get("answer") or intent_block.get("value")
        elif isinstance(intent_block, str):
            choice = intent_block
        if isinstance(choice, str) and choice in _PRISM_INTENT_LABELS:
            return choice
    except Exception:
        # Keep chat available if Prism is temporarily unavailable or not enabled on the key
        return fallback_intent
    return fallback_intent


@router.post("/chat", response_model=AIChatResponse)
async def ai_chat(
    payload: AIChatRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Answer family-history questions using hybrid RAG + Sarvam Prism routing + Sarvam 105B."""
    settings = get_settings()
    question = payload.question.strip()
    if not question:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a question to ask about your family history.",
        )

    # Resolve or create conversation inside this workspace
    conversation: Optional[AIConversation] = None
    if payload.conversation_id:
        conversation = (
            db.query(AIConversation)
            .filter(
                AIConversation.id == payload.conversation_id,
                AIConversation.workspace_id == family_id,
            )
            .first()
        )
        if not conversation:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found in this family space.",
            )
    else:
        conversation = AIConversation(
            workspace_id=family_id,
            user_id=current_user.id,
            family_member_id=payload.family_member_id,
            title=_derive_conversation_title(question),
            language_code=payload.language_code or "en-IN",
            message_count=0,
        )
        db.add(conversation)
        db.flush()

    # Save user message immediately
    user_msg = AIMessage(
        workspace_id=family_id,
        user_id=current_user.id,
        conversation_id=conversation.id,
        role="user",
        content=question,
        language_code=payload.language_code or "en-IN",
        grounded=False,
    )
    db.add(user_msg)
    db.flush()

    # Run hybrid RAG retrieval across all 8 workspace knowledge sources
    retrieved, indexed_count, graph_stats, detected_intent = retrieve_family_knowledge(
        db=db,
        workspace_id=family_id,
        query=question,
        user_id=current_user.id,
        family_member_id=payload.family_member_id or conversation.family_member_id,
        limit=payload.max_sources,
    )

    # Optional Sarvam Prism question-routing classification
    intent = await _classify_question_with_prism(
        question=question,
        fallback_intent=detected_intent,
        db=db,
        user_id=current_user.id,
        family_id=family_id,
    )

    graph_context = build_graph_context_text(graph_stats)
    can_answer_from_graph = bool(
        graph_context
        and intent in {"family_relationship", "relationship_count"}
        and graph_stats.get("total_members", 0) > 0
    )

    # Honest zero-hallucination guard when no matching family evidence exists
    if not retrieved and not can_answer_from_graph:
        answer_text = UNAVAILABLE_MESSAGE
        grounded = False
        model_used = settings.SARVAM_LLM_MODEL
    else:
        context_blocks: List[str] = []
        if graph_context:
            context_blocks.append(f"[VERIFIED FAMILY TREE FACTS]\n{graph_context}")

        for idx, item in enumerate(retrieved, start=1):
            label = item["source_type"].upper()
            year_txt = f" ({item['event_year']})" if item.get("event_year") else ""
            context_blocks.append(
                f"[SOURCE {idx} — {label}: {item['title']}{year_txt}]\n{item['content'][:1600]}"
            )

        # Include last 4 turns for natural follow-up context
        prior_msgs = (
            db.query(AIMessage)
            .filter(
                AIMessage.conversation_id == conversation.id,
                AIMessage.id != user_msg.id,
            )
            .order_by(AIMessage.created_at.desc())
            .limit(4)
            .all()
        )
        prior_msgs.reverse()
        history_block = ""
        if prior_msgs:
            history_lines = [
                f"{'User' if m.role == 'user' else 'Assistant'}: {m.content[:400]}"
                for m in prior_msgs
            ]
            history_block = "Recent conversation context:\n" + "\n".join(history_lines) + "\n\n"

        system_prompt = (
            "You are the warm, careful Family History AI companion for 'Yaadon Ka Safar'. "
            "Answer the user's question strictly using the provided VERIFIED FAMILY TREE FACTS and SOURCES. "
            "STRICT RULES:\n"
            "1. NEVER invent, guess, or assume names, dates, places, relatives, counts, or stories not explicitly present in the sources.\n"
            f"2. If the provided sources do not contain the answer, respond with this EXACT sentence and nothing else: {UNAVAILABLE_MESSAGE}\n"
            "3. For count questions (such as cousins, grandparents, siblings, or members), rely on the exact VERIFIED FAMILY TREE FACTS.\n"
            "4. Mention relevant memory titles, photo titles, family members, or event dates naturally when they appear in the sources.\n"
            f"5. Write your answer in the language corresponding to code '{payload.language_code or 'en-IN'}' "
            "(for example, 'en-IN' = clear warm English, 'hi-IN' = Hindi in Devanagari script).\n"
            "6. Keep responses clear, warm, concise, and easy for any family member to read."
        )
        user_prompt = (
            f"{history_block}"
            f"Detected intent: {_PRISM_INTENT_LABELS.get(intent, intent)}\n\n"
            f"Question: {question}\n\n"
            "Retrieved family records:\n"
            + "\n\n".join(context_blocks)
        )

        llm_result = await _sarvam_chat_completion(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=0.15,
            max_tokens=750,
            service_key="sarvam_105b",
            db=db,
            user_id=current_user.id,
            family_id=family_id,
        )
        answer_text = llm_result["content"].strip()
        model_used = llm_result["model"]
        grounded = UNAVAILABLE_MESSAGE.lower() not in answer_text.lower()

    # Optional Mayura translation if caller requested a distinct output language
    translated_content: Optional[str] = None
    translated_language: Optional[str] = None
    if (
        payload.translate_answer_to
        and payload.translate_answer_to != (payload.language_code or "en-IN")
        and answer_text
        and len(answer_text) <= 1000
    ):
        try:
            tr_res = await sarvam_translate.translate_text(
                answer_text,
                source_language_code=payload.language_code or "auto",
                target_language_code=payload.translate_answer_to,
                model=settings.SARVAM_TRANSLATE_MODEL,
                db=db,
                user_id=current_user.id,
                family_id=family_id,
            )
            if isinstance(tr_res, dict) and tr_res.get("translated_text"):
                translated_content = str(tr_res["translated_text"]).strip()
                translated_language = payload.translate_answer_to
        except Exception:
            pass

    assistant_msg = AIMessage(
        workspace_id=family_id,
        user_id=current_user.id,
        conversation_id=conversation.id,
        role="assistant",
        content=answer_text,
        language_code=payload.language_code or "en-IN",
        translated_content=translated_content,
        translated_language=translated_language,
        intent=intent,
        grounded=grounded,
        model_name=model_used,
    )
    db.add(assistant_msg)
    db.flush()

    # Persist attributed sources for this assistant message when grounded
    saved_sources: List[Dict[str, Any]] = []
    if grounded and retrieved:
        for item in retrieved:
            meta = dict(item.get("metadata") or {})
            meta["event_year"] = item.get("event_year")
            meta["language_code"] = item.get("language_code")
            src_row = AIAnswerSource(
                workspace_id=family_id,
                user_id=current_user.id,
                message_id=assistant_msg.id,
                knowledge_id=item.get("knowledge_id"),
                source_type=item["source_type"],
                source_id=item["source_id"],
                title=item["title"][:240],
                excerpt=item["excerpt"],
                relevance_score=float(item["relevance_score"]),
                metadata_json=json.dumps(meta, ensure_ascii=False),
            )
            db.add(src_row)
            db.flush()
            saved_sources.append({**item, "id": src_row.id, "metadata": meta})

    conversation.message_count = (conversation.message_count or 0) + 2
    conversation.updated_at = _utcnow()
    if conversation.title == "New Family History Chat":
        conversation.title = _derive_conversation_title(question)
    db.commit()
    db.refresh(user_msg)
    db.refresh(assistant_msg)
    db.refresh(conversation)

    serialized_user = _serialize_message(user_msg)
    serialized_assistant = _serialize_message(assistant_msg)
    grouped = group_sources_for_ui(saved_sources)

    return AIChatResponse(
        conversation_id=conversation.id,
        conversation_title=conversation.title,
        user_message=serialized_user,
        assistant_message=serialized_assistant,
        answer=answer_text,
        grounded=grounded,
        intent=intent,
        model=model_used,
        indexed_records=indexed_count,
        sources=[_to_source_item(s) for s in saved_sources],
        related_memories=[_to_source_item(s) for s in grouped["related_memories"]],
        related_photos=[_to_source_item(s) for s in grouped["related_photos"]],
        related_members=[_to_source_item(s) for s in grouped["related_members"]],
        related_events=[_to_source_item(s) for s in grouped["related_events"]],
    )


@router.post("/voice-question", response_model=AIVoiceQuestionResponse)
async def ai_voice_question(
    audio: UploadFile = File(...),
    language_code: str = Form("unknown"),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Transcribe a spoken family-history question via Sarvam Saaras Speech-to-Text."""
    audio_bytes, ext, mime_type = await validate_audio_upload(audio)
    filename = audio.filename or f"question{ext}"
    result = await sarvam_stt.transcribe_audio(
        audio_bytes=audio_bytes,
        filename=filename,
        content_type=mime_type,
        language_code=language_code or "unknown",
        mode="transcribe",
        db=db,
        user_id=current_user.id,
        family_id=family_id,
    )
    if not result.get("transcript"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Could not detect speech in the recording. Please try speaking closer to the microphone.",
        )
    return AIVoiceQuestionResponse(
        transcript=result["transcript"],
        language_code=result.get("language_code") or language_code or "en-IN",
        model=result["model"],
    )


@router.post("/voice-response")
async def ai_voice_response(
    payload: AIVoiceResponseRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Convert an AI family-history answer into natural spoken audio via Sarvam Bulbul TTS."""
    audio_bytes, _model, _speaker = await sarvam_tts.synthesize_narration(
        text=payload.text,
        language_code=payload.language_code or "en-IN",
        speaker=payload.speaker,
        db=db,
        user_id=current_user.id,
        family_id=family_id,
    )
    return Response(
        content=audio_bytes,
        media_type="audio/wav",
        headers={"Content-Disposition": 'inline; filename="family-answer.wav"'},
    )


@router.get("/conversations", response_model=List[AIConversationSummary])
def list_conversations(
    search: Optional[str] = Query(default=None, max_length=160),
    limit: int = Query(default=50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """List saved AI conversations in the active family workspace with optional search."""
    q = db.query(AIConversation).filter(AIConversation.workspace_id == family_id)
    cleaned_search = (search or "").strip()
    if cleaned_search:
        pattern = f"%{cleaned_search}%"
        matching_msg_convs = (
            db.query(AIMessage.conversation_id)
            .filter(
                AIMessage.workspace_id == family_id,
                AIMessage.content.ilike(pattern),
            )
            .subquery()
        )
        q = q.filter(
            or_(
                AIConversation.title.ilike(pattern),
                AIConversation.id.in_(matching_msg_convs),
            )
        )

    conversations = q.order_by(AIConversation.updated_at.desc()).limit(limit).all()
    summaries: List[AIConversationSummary] = []
    for conv in conversations:
        last_msg = (
            db.query(AIMessage)
            .filter(AIMessage.conversation_id == conv.id)
            .order_by(AIMessage.created_at.desc())
            .first()
        )
        preview = ""
        if last_msg and last_msg.content:
            preview = last_msg.content[:110] + ("…" if len(last_msg.content) > 110 else "")
        summaries.append(
            AIConversationSummary(
                id=conv.id,
                title=conv.title,
                language_code=conv.language_code,
                family_member_id=conv.family_member_id,
                message_count=conv.message_count,
                last_message_preview=preview,
                created_at=conv.created_at,
                updated_at=conv.updated_at,
            )
        )
    return summaries


@router.get("/conversations/{conversation_id}", response_model=AIConversationDetail)
def get_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Fetch a single saved conversation with ordered messages and attributed sources."""
    conv = (
        db.query(AIConversation)
        .filter(
            AIConversation.id == conversation_id,
            AIConversation.workspace_id == family_id,
        )
        .first()
    )
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found.",
        )

    messages = (
        db.query(AIMessage)
        .filter(
            AIMessage.conversation_id == conv.id,
            AIMessage.workspace_id == family_id,
        )
        .order_by(AIMessage.created_at.asc())
        .all()
    )
    return AIConversationDetail(
        id=conv.id,
        title=conv.title,
        language_code=conv.language_code,
        family_member_id=conv.family_member_id,
        message_count=conv.message_count,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=[_serialize_message(m) for m in messages],
    )


@router.delete("/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Delete a saved conversation and its cascaded messages & answer sources."""
    conv = (
        db.query(AIConversation)
        .filter(
            AIConversation.id == conversation_id,
            AIConversation.workspace_id == family_id,
        )
        .first()
    )
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found.",
        )
    db.delete(conv)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/suggested-questions", response_model=SuggestedQuestionsResponse)
def get_suggested_questions(
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Return personalized heritage questions based on real records in the workspace."""
    _indexed, graph_stats = sync_workspace_knowledge_base(
        db=db,
        workspace_id=family_id,
        user_id=current_user.id,
    )
    questions = generate_suggested_questions(graph_stats)
    stats_out = {
        "total_members": int(graph_stats.get("total_members", 0)),
        "total_memories": int(graph_stats.get("total_memories", 0)),
        "total_photos": int(graph_stats.get("total_photos", 0)),
        "total_documents": int(graph_stats.get("total_documents", 0)),
        "total_events": int(graph_stats.get("total_events", 0)),
        "total_generations": int(graph_stats.get("total_generations", 0)),
    }
    return SuggestedQuestionsResponse(questions=questions, workspace_stats=stats_out)


@router.post("/search-family-history", response_model=FamilyHistorySearchResponse)
def search_family_history(
    payload: FamilyHistorySearchRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Run hybrid semantic + SQL search across all 8 family-history sources."""
    results, indexed_count, _stats, _intent = retrieve_family_knowledge(
        db=db,
        workspace_id=family_id,
        query=payload.query,
        user_id=current_user.id,
        source_types=payload.source_types,
        year_filter=payload.year,
        family_member_id=payload.family_member_id,
        limit=payload.limit,
        min_score=0.10,
    )
    source_items = [_to_source_item(r) for r in results]
    grouped_raw = group_sources_for_ui(results)
    grouped_out = {
        k: [_to_source_item(item) for item in items]
        for k, items in grouped_raw.items()
    }
    return FamilyHistorySearchResponse(
        query=payload.query.strip(),
        total_results=len(source_items),
        indexed_records=indexed_count,
        results=source_items,
        grouped=grouped_out,
    )
