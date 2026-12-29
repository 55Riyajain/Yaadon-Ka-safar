import json
import time
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.sarvam import ConsentRecord, SarvamUsageLog
from app.models.user import User
from app.schemas.sarvam import (
    BulbulSpeakRequest,
    ConsentCreateRequest,
    ConsentResponse,
    DubbingJobCreateRequest,
    FamilyConnectionsRequest,
    FamilyQuizRequest,
    MemoryClassifyRequest,
    MetadataSuggestRequest,
    PrismDecisionRequest,
    SingleMemoryAskRequest,
    StoryChaptersRequest,
    StoryGapsRequest,
    StoryGenerateRequest,
    StoryHighlightsRequest,
    StorySummarizeRequest,
    TimelineExtractRequest,
    TokenFactoryChatRequest,
    TranslateRequest,
    UsageLogResponse,
    VoiceAgentDeploymentRequest,
    VoiceCloneSpeakRequest,
)
from app.services import (
    sarvam_content_studio,
    sarvam_dictate,
    sarvam_doc_ai,
    sarvam_prism,
    sarvam_stt,
    sarvam_token_factory,
    sarvam_translate,
    sarvam_tts,
    sarvam_voice_agents,
    story_generator,
)
from app.services.sarvam_client import log_sarvam_usage, read_validated_upload
from app.utils.config import get_settings
from app.utils.dependencies import get_current_user, require_user_family

router = APIRouter(prefix="/api/sarvam", tags=["Sarvam AI Suite"])

_AUDIO_EXTENSIONS = {
    ".wav",
    ".mp3",
    ".m4a",
    ".mp4",
    ".ogg",
    ".opus",
    ".flac",
    ".aac",
    ".webm",
}
_DOCUMENT_EXTENSIONS = {
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".tiff",
    ".doc",
    ".docx",
    ".ppt",
    ".pptx",
    ".xls",
    ".xlsx",
    ".html",
    ".htm",
}


async def _run_tracked(
    db: Session,
    user: User,
    service: str,
    operation: str,
    coro,
    *,
    model: Optional[str] = None,
    input_chars: Optional[int] = None,
):
    started = time.monotonic()
    try:
        result = await coro
        log_sarvam_usage(
            db,
            service=service,
            model=model,
            operation=operation,
            user_id=user.id,
            family_id=user.family_id,
            status_code=200,
            latency_ms=int((time.monotonic() - started) * 1000),
            input_chars=input_chars,
            success=True,
        )
        return result
    except HTTPException as exc:
        log_sarvam_usage(
            db,
            service=service,
            model=model,
            operation=operation,
            user_id=user.id,
            family_id=user.family_id,
            status_code=exc.status_code,
            latency_ms=int((time.monotonic() - started) * 1000),
            input_chars=input_chars,
            success=False,
            error_summary=str(exc.detail),
        )
        raise


def _require_consent(consent_granted: bool, label: str) -> None:
    if not consent_granted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Explicit family-member consent is required before using {label}.",
        )


@router.get("/capabilities")
def get_sarvam_capabilities(_current_user: User = Depends(get_current_user)):
    """Report which Sarvam AI integrations are configured on the server (never exposes secrets)."""
    settings = get_settings()
    core_ready = bool(settings.SARVAM_API_KEY.strip())
    voice_agents_ready = bool(
        settings.SARVAM_VOICE_AGENTS_API_KEY.strip()
        and settings.SARVAM_ORG_ID.strip()
        and settings.SARVAM_WORKSPACE_ID.strip()
    )
    return {
        "sarvam_105b": {
            "label": "Sarvam 105B",
            "available": core_ready,
            "status": "operational" if core_ready else "missing_key",
            "model": settings.SARVAM_LLM_MODEL,
            "conversations_model": settings.SARVAM_LLM_CONVERSATIONS_MODEL,
            "role": "Family Memory Companion, story generation & grounded family-history Q&A",
        },
        "token_factory": {
            "label": "Token Factory",
            "available": core_ready,
            "status": "operational" if core_ready else "missing_key",
            "endpoints": ["/api/sarvam/models", "/api/sarvam/chat", "/api/sarvam/usage"],
            "role": "Central model catalog, reasoning access & family usage tracking",
        },
        "sarvam_prism": {
            "label": "Sarvam Prism",
            "available": core_ready,
            "status": "operational" if core_ready else "missing_key",
            "model": settings.SARVAM_PRISM_MODEL,
            "endpoints": ["/api/sarvam/prism/decide", "/api/sarvam/prism/classify-memory"],
            "role": "Memory classification, sensitivity moderation & archival tagging",
        },
        "saaras": {
            "label": "Saaras",
            "available": core_ready,
            "status": "operational" if core_ready else "missing_key",
            "model": settings.SARVAM_STT_MODEL,
            "endpoints": ["/api/sarvam/saaras/transcribe"],
            "role": "Voice recording transcription & searchable transcripts",
        },
        "bulbul": {
            "label": "Bulbul",
            "available": core_ready,
            "status": "operational" if core_ready else "missing_key",
            "model": settings.SARVAM_TTS_MODEL,
            "endpoints": ["/api/sarvam/bulbul/speak"],
            "role": "Natural voice narration saved separately from original recordings",
        },
        "dictate": {
            "label": "Dictate",
            "available": core_ready,
            "status": "operational" if core_ready else "missing_key",
            "endpoints": ["/api/sarvam/dictate"],
            "role": "Short voice clip (≤30s) to clean memory descriptions",
        },
        "mayura_translate": {
            "label": "Mayura / Sarvam Translate",
            "available": core_ready,
            "status": "operational" if core_ready else "missing_key",
            "model": settings.SARVAM_TRANSLATE_MODEL,
            "formal_model": settings.SARVAM_FORMAL_TRANSLATE_MODEL,
            "endpoints": ["/api/sarvam/translate", "/api/sarvam/translate/documents"],
            "role": "Multilingual family stories & document translation",
        },
        "document_ai": {
            "label": "Document AI",
            "available": core_ready,
            "status": "operational" if core_ready else "missing_key",
            "endpoints": ["/api/sarvam/doc-ai/{operation}", "/api/sarvam/doc-ai/jobs/{job_id}/status", "/api/sarvam/doc-ai/jobs/{job_id}/results"],
            "role": "Digitise old letters, certificates & family documents",
        },
        "voice_agents": {
            "label": "Voice Agents",
            "available": voice_agents_ready,
            "status": "operational" if voice_agents_ready else "missing_key",
            "endpoints": ["/api/sarvam/voice-agents/deployments", "/api/sarvam/voice-agents/boards", "/api/sarvam/voice-agents/{app_id}/interactions"],
            "role": "Interactive voice-based family history assistant (Samvaad)",
        },
        "content_studio": {
            "label": "Content Studio",
            "available": core_ready,
            "status": "operational" if core_ready else "missing_key",
            "endpoints": ["/api/sarvam/voices", "/api/sarvam/voices/clone", "/api/sarvam/dubbing/jobs"],
            "role": "Consent-gated voice cloning & multilingual dubbing jobs",
        },
        "cowork": {
            "label": "Cowork",
            "available": False,
            "status": "connector_only",
            "endpoints": ["/api/sarvam/cowork/export-schema"],
            "role": "Optional custom-connector automation workflow (no public REST endpoint documented on docs.sarvam.ai)",
        },
    }


# --- Usage Tracking & Consent Management ---
@router.get("/usage")
def get_usage_summary(
    limit: int = Query(30, ge=1, le=200),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(SarvamUsageLog)
        .filter(SarvamUsageLog.family_id == family_id)
        .order_by(SarvamUsageLog.created_at.desc())
        .limit(limit)
        .all()
    )
    grouped = (
        db.query(
            SarvamUsageLog.service,
            func.count(SarvamUsageLog.id).label("calls"),
        )
        .filter(SarvamUsageLog.family_id == family_id)
        .group_by(SarvamUsageLog.service)
        .all()
    )
    return {
        "total_calls": sum(r.calls for r in grouped),
        "by_service": {r.service: r.calls for r in grouped},
        "recent": [UsageLogResponse.model_validate(r) for r in rows],
    }


@router.get("/consents", response_model=List[ConsentResponse])
def list_consents(
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(ConsentRecord)
        .filter(ConsentRecord.family_id == family_id)
        .order_by(ConsentRecord.granted_at.desc())
        .all()
    )
    return [ConsentResponse.model_validate(r) for r in rows]


@router.post("/consents", response_model=ConsentResponse, status_code=status.HTTP_201_CREATED)
def create_consent(
    payload: ConsentCreateRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    record = ConsentRecord(
        family_id=family_id,
        memory_id=payload.memory_id,
        granted_by_user_id=current_user.id,
        consent_type=payload.consent_type,
        subject_name=payload.subject_name.strip(),
        granted=payload.granted,
        consent_note=payload.consent_note.strip() if payload.consent_note else None,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return ConsentResponse.model_validate(record)


@router.post("/consents/{consent_id}/revoke", response_model=ConsentResponse)
def revoke_consent(
    consent_id: str,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    record = (
        db.query(ConsentRecord)
        .filter(ConsentRecord.id == consent_id, ConsentRecord.family_id == family_id)
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consent record not found.")
    record.granted = False
    record.revoked_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(record)
    return ConsentResponse.model_validate(record)


@router.get("/cowork/export-schema")
def get_cowork_export_schema(_current_user: User = Depends(get_current_user)):
    """Provide an optional custom-connector export template (does not invent a public Cowork REST API)."""
    return {
        "product": "Sarvam Cowork",
        "integration_mode": "custom_connector_workflow",
        "public_rest_api": False,
        "note": (
            "Sarvam Cowork has no public REST API documented on docs.sarvam.ai. "
            "Use this JSON export schema with your own approved webhook or workspace connector."
        ),
        "sample_payload_schema": {
            "event": "family_memory.archived",
            "family_space_id": "string",
            "memory_id": "string",
            "title": "string",
            "language": "hi-IN | en-IN | ...",
            "category": "string",
            "sensitivity_level": "normal | sensitive | review",
            "has_recording_consent": "boolean",
            "voice_cloning_consent": "boolean",
            "transcript_ready": "boolean",
            "translations_available": ["string"],
            "created_at": "ISO-8601 timestamp",
        },
        "recommended_automations": [
            "Notify family keepers when a new memory is flagged for sensitivity review.",
            "Trigger weekly family-history digest emails for relatives living far away.",
            "Queue newly digitized Document AI letters for family member tagging.",
        ],
    }


# --- 1 & 2. Sarvam 105B & Token Factory ---
@router.get("/models")
async def token_factory_list_models(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await _run_tracked(
        db, current_user, "token_factory", "GET /v2/models", sarvam_token_factory.list_models()
    )


@router.get("/models/{model_id}")
async def token_factory_get_model(
    model_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await _run_tracked(
        db,
        current_user,
        "token_factory",
        f"GET /v2/models/{model_id}",
        sarvam_token_factory.get_model(model_id),
        model=model_id,
    )


@router.post("/chat")
async def token_factory_chat(
    payload: TokenFactoryChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    messages = [{"role": m.role, "content": m.content} for m in payload.messages]
    chosen_model = payload.model or get_settings().SARVAM_LLM_MODEL
    return await _run_tracked(
        db,
        current_user,
        "token_factory",
        "POST /v2/chat/completions",
        sarvam_token_factory.chat_completion(
            messages=messages,
            model=payload.model,
            temperature=payload.temperature,
            max_tokens=payload.max_tokens,
        ),
        model=chosen_model,
        input_chars=sum(len(m["content"]) for m in messages),
    )


@router.post("/story/generate")
async def sarvam_story_generate(
    payload: StoryGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await story_generator.generate_family_story(
        transcript=payload.transcript,
        title=payload.title,
        member_name=payload.member_name,
        language_code=payload.language_code,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


@router.post("/story/summarize")
async def sarvam_story_summarize(
    payload: StorySummarizeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await story_generator.summarize_family_memory(
        text=payload.text,
        title=payload.title,
        language_code=payload.language_code,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


@router.post("/story/suggest-metadata")
async def sarvam_story_suggest_metadata(
    payload: MetadataSuggestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await story_generator.suggest_memory_metadata(
        text=payload.text,
        language_code=payload.language_code,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


@router.post("/timeline/extract")
async def sarvam_timeline_extract(
    payload: TimelineExtractRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await story_generator.extract_timeline_entities(
        [m.model_dump() for m in payload.memories],
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


@router.post("/story/chapters")
async def sarvam_story_chapters(
    payload: StoryChaptersRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await story_generator.generate_story_chapters(
        text=payload.text,
        title=payload.title,
        duration_sec=payload.duration_sec,
        language_code=payload.language_code,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


@router.post("/story/highlights")
async def sarvam_story_highlights(
    payload: StoryHighlightsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await story_generator.extract_memory_highlights(
        text=payload.text,
        title=payload.title,
        language_code=payload.language_code,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


@router.post("/story/gaps")
async def sarvam_story_gaps(
    payload: StoryGapsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await story_generator.discover_story_gaps(
        text=payload.text,
        title=payload.title,
        metadata_note=payload.metadata_note,
        language_code=payload.language_code,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


@router.post("/story/ask")
async def sarvam_story_ask(
    payload: SingleMemoryAskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await story_generator.ask_single_memory(
        title=payload.title,
        member_name=payload.member_name,
        memory_date=payload.memory_date,
        location=payload.location,
        text=payload.text,
        question=payload.question,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


@router.post("/family/connections")
async def sarvam_family_connections(
    payload: FamilyConnectionsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await story_generator.discover_family_connections(
        memories=[m.model_dump() for m in payload.memories],
        known_members=[m.model_dump() for m in payload.known_members],
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


@router.post("/family/quiz")
async def sarvam_family_quiz(
    payload: FamilyQuizRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await story_generator.generate_family_quiz(
        memories=[m.model_dump() for m in payload.memories],
        language_code=payload.language_code,
        count=payload.count,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


# --- 3. Sarvam Prism (Decisions API) ---
@router.post("/prism/decide")
async def prism_decide(
    payload: PrismDecisionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    questions = {k: v.model_dump(exclude_none=True) for k, v in payload.questions.items()}
    return await sarvam_prism.evaluate_decisions(
        state=payload.state,
        questions=questions,
        model=payload.model,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


@router.post("/prism/classify-memory")
async def prism_classify_memory(
    payload: MemoryClassifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await sarvam_prism.classify_family_memory(
        payload.text,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


# --- 4. Saaras (Direct Speech-to-Text) ---
@router.post("/saaras/transcribe")
async def saaras_transcribe(
    file: UploadFile = File(...),
    language_code: str = Form("hi-IN"),
    mode: str = Form("transcribe"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    data, filename, content_type = await read_validated_upload(
        file, settings.MAX_AUDIO_UPLOAD_MB, _AUDIO_EXTENSIONS, label="audio"
    )
    return await sarvam_stt.transcribe_audio(
        audio_bytes=data,
        filename=filename,
        content_type=content_type,
        language_code=language_code,
        mode=mode,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )


# --- 5. Bulbul (Direct Text-to-Speech) ---
@router.post("/bulbul/speak")
async def bulbul_speak(
    payload: BulbulSpeakRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    wav_bytes, media_type, speaker = await sarvam_tts.synthesize_narration(
        text=payload.text,
        language_code=payload.language_code,
        speaker=payload.speaker,
        db=db,
        user_id=current_user.id,
        family_id=current_user.family_id,
    )
    return Response(
        content=wav_bytes,
        media_type=media_type,
        headers={"X-Sarvam-Speaker": speaker},
    )


# --- 6. Dictate (<= 30s audio clip to clean formatted text) ---
@router.post("/dictate")
async def dictate_clip(
    file: UploadFile = File(...),
    language_code: Optional[str] = Form("auto"),
    mode: Optional[str] = Form(None),
    vocabulary: Optional[str] = Form(None),
    context: Optional[str] = Form(None),
    style: Optional[str] = Form(None),
    output_rules: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    data, filename, content_type = await read_validated_upload(
        file, settings.MAX_AUDIO_UPLOAD_MB, _AUDIO_EXTENSIONS, label="audio clip"
    )
    return await _run_tracked(
        db,
        current_user,
        "dictate",
        "POST /v2/dictate",
        sarvam_dictate.dictate_audio_clip(
            audio_bytes=data,
            filename=filename,
            content_type=content_type,
            language_code=language_code,
            mode=mode,
            vocabulary=vocabulary,
            context=context,
            style=style,
            output_rules=output_rules,
        ),
        input_chars=len(data),
    )


# --- 7. Mayura & Sarvam Translate (Text + Document Translation) ---
@router.post("/translate")
async def translate_text(
    payload: TranslateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await _run_tracked(
        db,
        current_user,
        "mayura_translate",
        "POST /translate",
        sarvam_translate.translate_text(
            payload.input,
            source_language_code=payload.source_language_code,
            target_language_code=payload.target_language_code,
            model=payload.model,
            mode=payload.mode,
            output_script=payload.output_script,
            numerals_format=payload.numerals_format,
            speaker_gender=payload.speaker_gender,
        ),
        model=payload.model,
        input_chars=len(payload.input),
    )


@router.post("/translate/documents")
async def translate_document(
    file: UploadFile = File(...),
    source_language_code: str = Form("en-IN"),
    target_language_codes: str = Form(..., description='JSON array e.g. ["hi-IN","ta-IN"]'),
    job_name: Optional[str] = Form(None),
    genre: Optional[str] = Form(None),
    use_native_numerals: Optional[bool] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        parsed_targets = json.loads(target_language_codes)
    except json.JSONDecodeError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="target_language_codes must be a valid JSON array of language codes.",
        )
    if not isinstance(parsed_targets, list) or not parsed_targets or not all(
        isinstance(item, str) and item.strip() for item in parsed_targets
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="target_language_codes must be a non-empty list of language code strings.",
        )

    settings = get_settings()
    data, filename, content_type = await read_validated_upload(
        file, settings.MAX_DOCUMENT_UPLOAD_MB, _DOCUMENT_EXTENSIONS, label="document"
    )
    return await _run_tracked(
        db,
        current_user,
        "mayura_translate",
        "POST /translate/document/jobs",
        sarvam_translate.create_and_start_document_translation(
            file_bytes=data,
            filename=filename,
            content_type=content_type,
            source_language_code=source_language_code,
            target_language_codes=[t.strip() for t in parsed_targets],
            job_name=job_name,
            genre=genre,
            use_native_numerals=use_native_numerals,
        ),
        input_chars=len(data),
    )


@router.get("/translate/documents/{job_id}/status")
async def translate_document_status(job_id: str, _current_user: User = Depends(get_current_user)):
    return await sarvam_translate.get_document_translation_status(job_id)


@router.post("/translate/documents/{job_id}/export")
async def translate_document_export(
    job_id: str,
    lang: str = Query(..., min_length=2, max_length=16),
    _current_user: User = Depends(get_current_user),
):
    return await sarvam_translate.export_document_translation(job_id, lang)


@router.get("/translate/documents/{job_id}/export/status")
async def translate_document_export_status(
    job_id: str,
    _current_user: User = Depends(get_current_user),
):
    return await sarvam_translate.get_document_translation_export_status(job_id)


# --- 8. Document AI (Sarvam Vision) ---
@router.post("/doc-ai/{operation}")
async def doc_ai_submit(
    operation: str,
    file: UploadFile = File(...),
    language: Optional[str] = Form("en-IN"),
    output_format: Optional[str] = Form(None),
    schema_json: Optional[str] = Form(None, alias="schema"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    data, filename, content_type = await read_validated_upload(
        file, settings.MAX_DOCUMENT_UPLOAD_MB, _DOCUMENT_EXTENSIONS, label="document"
    )
    return await _run_tracked(
        db,
        current_user,
        "document_ai",
        f"POST /doc-ai/v1/job/{operation}",
        sarvam_doc_ai.submit_doc_ai_job(
            operation=operation,
            file_bytes=data,
            filename=filename,
            content_type=content_type,
            language=language,
            output_format=output_format,
            schema_json=schema_json,
        ),
        input_chars=len(data),
    )


@router.get("/doc-ai/jobs/{job_id}/status")
async def doc_ai_status(job_id: str, _current_user: User = Depends(get_current_user)):
    return await sarvam_doc_ai.get_doc_ai_status(job_id)


@router.get("/doc-ai/jobs/{job_id}/results")
async def doc_ai_results(job_id: str, _current_user: User = Depends(get_current_user)):
    return await sarvam_doc_ai.get_doc_ai_results(job_id)


# --- 9. Content Studio: Consent-Gated Instant Voice Cloning & Dubbing ---
@router.get("/voices")
async def voices_list(_current_user: User = Depends(get_current_user)):
    return await sarvam_content_studio.list_cloned_voices()


@router.post("/voices/create")
async def voices_create(
    file: UploadFile = File(...),
    name: str = Form(..., min_length=1, max_length=100),
    language: str = Form(..., min_length=2, max_length=16),
    style: Optional[str] = Form(None),
    gender: Optional[str] = Form(None),
    remove_background_noise: bool = Form(True),
    consent_granted: bool = Form(False),
    subject_name: Optional[str] = Form(None),
    consent_note: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    _require_consent(consent_granted, "voice cloning")
    settings = get_settings()
    data, filename, content_type = await read_validated_upload(
        file, settings.MAX_MEDIA_UPLOAD_MB, _AUDIO_EXTENSIONS, label="reference audio"
    )
    result = await _run_tracked(
        db,
        current_user,
        "content_studio",
        "POST /voices/create",
        sarvam_content_studio.create_cloned_voice(
            audio_bytes=data,
            filename=filename,
            content_type=content_type,
            name=name,
            language=language,
            style=style,
            gender=gender,
            remove_background_noise=remove_background_noise,
        ),
        input_chars=len(data),
    )
    db.add(
        ConsentRecord(
            family_id=family_id,
            granted_by_user_id=current_user.id,
            consent_type="voice_cloning",
            subject_name=(subject_name or name).strip()[:150],
            granted=True,
            consent_note=(consent_note or "Voice profile creation consent confirmed.").strip()[:500],
        )
    )
    db.commit()
    return result


@router.delete("/voices/{voice_id}")
async def voices_delete(voice_id: str, _current_user: User = Depends(get_current_user)):
    await sarvam_content_studio.delete_cloned_voice(voice_id)
    return {"deleted": True, "voice_id": voice_id}


@router.post("/voices/clone")
async def voices_clone_speak(
    payload: VoiceCloneSpeakRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    _require_consent(payload.consent_granted, "voice synthesis")
    audio_bytes, media_type = await _run_tracked(
        db,
        current_user,
        "content_studio",
        "POST /voices/clone",
        sarvam_content_studio.clone_speech_with_voice_id(
            voice_id=payload.voice_id,
            text=payload.text,
            language_code=payload.language_code,
            speech_sample_rate=payload.speech_sample_rate,
        ),
        input_chars=len(payload.text),
    )
    db.add(
        ConsentRecord(
            family_id=family_id,
            granted_by_user_id=current_user.id,
            consent_type="voice_cloning",
            subject_name=(payload.subject_name or payload.voice_id).strip()[:150],
            granted=True,
            consent_note=(payload.consent_note or "Speech synthesis consent confirmed.").strip()[:500],
        )
    )
    db.commit()
    return Response(content=audio_bytes, media_type=media_type)


@router.post("/voices/clone-upload")
async def voices_clone_with_upload(
    ref_audio: UploadFile = File(...),
    text: str = Form(..., min_length=1, max_length=2000),
    language_code: Optional[str] = Form(None),
    speech_sample_rate: Optional[int] = Form(22050),
    consent_granted: bool = Form(False),
    subject_name: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    _require_consent(consent_granted, "instant voice cloning")
    settings = get_settings()
    data, filename, content_type = await read_validated_upload(
        ref_audio, settings.MAX_AUDIO_UPLOAD_MB, _AUDIO_EXTENSIONS, label="reference audio"
    )
    audio_bytes, media_type = await _run_tracked(
        db,
        current_user,
        "content_studio",
        "POST /voices/clone-upload",
        sarvam_content_studio.clone_speech_with_reference_audio(
            audio_bytes=data,
            filename=filename,
            content_type=content_type,
            text=text,
            language_code=language_code,
            speech_sample_rate=speech_sample_rate,
        ),
        input_chars=len(text),
    )
    db.add(
        ConsentRecord(
            family_id=family_id,
            granted_by_user_id=current_user.id,
            consent_type="voice_cloning",
            subject_name=(subject_name or "Reference speaker").strip()[:150],
            granted=True,
            consent_note="Instant voice cloning consent confirmed.",
        )
    )
    db.commit()
    return Response(content=audio_bytes, media_type=media_type)


@router.post("/dubbing/jobs")
async def dubbing_create(
    payload: DubbingJobCreateRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    _require_consent(payload.consent_granted, "multilingual dubbing")
    result = await _run_tracked(
        db,
        current_user,
        "content_studio",
        "POST /dubbing/jobs",
        sarvam_content_studio.create_dubbing_job(
            target_language_codes=payload.target_language_codes,
            source_language_code=payload.source_language_code,
            num_speakers=payload.num_speakers,
            export_options=payload.export_options,
            editor_flow=payload.editor_flow,
        ),
    )
    db.add(
        ConsentRecord(
            family_id=family_id,
            granted_by_user_id=current_user.id,
            consent_type="dubbing",
            subject_name=(payload.subject_name or "Family speakers").strip()[:150],
            granted=True,
            consent_note="Multilingual dubbing consent confirmed.",
        )
    )
    db.commit()
    return result


@router.get("/dubbing/jobs/{job_id}/live-status")
async def dubbing_live_status(job_id: str, _current_user: User = Depends(get_current_user)):
    return await sarvam_content_studio.get_dubbing_live_status(job_id)


@router.get("/dubbing/jobs/{job_id}/export-status")
async def dubbing_export_status(
    job_id: str,
    limit: int = Query(10, ge=1, le=100),
    _current_user: User = Depends(get_current_user),
):
    return await sarvam_content_studio.get_dubbing_export_status(job_id, limit=limit)


# --- 10. Voice Agents (Samvaad) ---
@router.get("/voice-agents/deployments")
async def voice_agents_list_deployments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await _run_tracked(
        db, current_user, "voice_agents", "GET deployments", sarvam_voice_agents.list_deployments()
    )


@router.post("/voice-agents/deployments")
async def voice_agents_create_deployment(
    payload: VoiceAgentDeploymentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await _run_tracked(
        db,
        current_user,
        "voice_agents",
        "POST deployments",
        sarvam_voice_agents.create_deployment(payload.payload),
    )


@router.get("/voice-agents/deployments/{deployment_id}")
async def voice_agents_get_deployment(
    deployment_id: str,
    _current_user: User = Depends(get_current_user),
):
    return await sarvam_voice_agents.get_deployment(deployment_id)


@router.get("/voice-agents/boards")
async def voice_agents_list_boards(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await _run_tracked(
        db, current_user, "voice_agents", "GET boards", sarvam_voice_agents.list_boards()
    )


@router.get("/voice-agents/{app_id}/interactions")
async def voice_agents_list_interactions(
    app_id: str,
    start_datetime: Optional[str] = Query(None),
    end_datetime: Optional[str] = Query(None),
    filter_conditions: Optional[str] = Query(None),
    _current_user: User = Depends(get_current_user),
):
    return await sarvam_voice_agents.list_interactions(
        app_id=app_id,
        start_datetime=start_datetime,
        end_datetime=end_datetime,
        filter_conditions=filter_conditions,
    )
