import json
import re
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.services.sarvam_client import sarvam_request
from app.utils.config import get_settings


def _parse_json_object(raw_text: str) -> Dict[str, Any]:
    """Safely parse a JSON object returned by Sarvam 105B, stripping optional code fences."""
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        return {}


async def _sarvam_chat_completion(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.25,
    max_tokens: int = 700,
    *,
    service_key: str = "sarvam_105b",
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Dict[str, str]:
    settings = get_settings()
    body = {
        "model": settings.SARVAM_LLM_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
    }

    payload = await sarvam_request(
        "POST",
        "/v2/chat/completions",
        service_label="Sarvam 105B API",
        service_key=service_key,
        model_name=settings.SARVAM_LLM_MODEL,
        json_body=body,
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
        input_chars=len(system_prompt) + len(user_prompt),
    )

    choices = payload.get("choices") if isinstance(payload, dict) else []
    content = ""
    if choices and isinstance(choices[0], dict):
        content = (choices[0].get("message") or {}).get("content") or ""

    if not content.strip():
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Sarvam LLM returned an empty response.",
        )

    return {
        "content": content.strip(),
        "model": settings.SARVAM_LLM_MODEL,
    }


async def generate_family_story(
    transcript: str,
    title: str,
    member_name: str | None = None,
    language_code: str = "hi-IN",
    *,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Dict[str, str]:
    """Turn a raw spoken transcript into a warm written memory without inventing facts."""
    cleaned = transcript.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Transcript is required to generate a family story.",
        )

    speaker_label = member_name or "a family member"
    system_prompt = (
        "You are a careful family archivist for 'Yaadon Ka Safar'. "
        "Rewrite the given spoken family transcript into a clear, heartfelt written memory. "
        "STRICT RULES:\n"
        "1. Preserve the exact original meaning, emotions, names, places, and facts.\n"
        "2. NEVER invent dates, people, recipes, dialogue, events, or details not in the transcript.\n"
        "3. Keep the story in the exact language specified by the language code (for example hi-IN = Hindi in Devanagari script, en-IN = English).\n"
        "4. Write in 1 to 3 clean, readable paragraphs without headings or bullet points."
    )
    user_prompt = (
        f"Memory title: {title}\n"
        f"Storyteller: {speaker_label}\n"
        f"Target language code: {language_code}\n\n"
        f"Original transcript:\n{cleaned}"
    )

    return await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.2,
        max_tokens=800,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
    )


async def summarize_family_memory(
    text: str,
    title: str = "",
    language_code: str = "en-IN",
    *,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Dict[str, str]:
    """Generate a concise 1-2 sentence archival summary strictly from the provided text."""
    cleaned = text.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Text is required to summarize a memory.",
        )

    system_prompt = (
        "You are a careful family archivist for 'Yaadon Ka Safar'. "
        "Summarize the provided family memory into 1 or 2 warm, clear sentences. "
        "NEVER invent facts, names, dates, or places not present in the text. "
        "Write in the language specified by the language code."
    )
    user_prompt = (
        f"Title: {title or 'Untitled memory'}\n"
        f"Target language code: {language_code}\n\n"
        f"Memory text:\n{cleaned}"
    )
    return await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.15,
        max_tokens=220,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
    )


async def suggest_memory_metadata(
    text: str,
    language_code: str = "en-IN",
    *,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Suggest a concise title, 1-sentence summary, category, and tags grounded in the text."""
    cleaned = text.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide a transcript or notes to suggest a title and category.",
        )

    system_prompt = (
        "You are a family archivist for 'Yaadon Ka Safar'. "
        "Return ONLY valid JSON with keys: "
        '{"title": string, "summary": string, "category": string, "tags": [string]}. '
        "Allowed categories: Childhood, Recipes, Traditions, Journeys, Letters, Milestones. "
        "Include up to 5 short lowercase tags. NEVER invent people, dates, or places not in the text. "
        "Write title and summary in the target language code."
    )
    user_prompt = f"Target language code: {language_code}\n\nMemory text:\n{cleaned}"
    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.15,
        max_tokens=300,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
    )
    parsed = _parse_json_object(result["content"])
    allowed_categories = {"Childhood", "Recipes", "Traditions", "Journeys", "Letters", "Milestones"}
    raw_cat = str(parsed.get("category") or "").strip().title()
    category = raw_cat if raw_cat in allowed_categories else "Childhood"
    tags = parsed.get("tags") if isinstance(parsed.get("tags"), list) else []
    clean_tags = [str(t).strip().lower()[:32] for t in tags if str(t).strip()][:5]
    return {
        "title": str(parsed.get("title") or "").strip()[:160],
        "summary": str(parsed.get("summary") or "").strip()[:500],
        "category": category,
        "tags": clean_tags,
        "model": result["model"],
    }


async def extract_timeline_entities(
    memories: List[dict],
    *,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Extract people, places, dates, and milestone events strictly from saved memories."""
    if not memories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one memory before extracting timeline details.",
        )

    blocks = []
    for idx, mem in enumerate(memories[:20], start=1):
        blocks.append(
            f"[Memory {idx}] Title: {mem.get('title', '')} | "
            f"Date: {mem.get('date', '')} | "
            f"Storyteller: {mem.get('member_name', '')} | "
            f"Location: {mem.get('location', '')}\n"
            f"Text: {str(mem.get('text', ''))[:600]}"
        )

    system_prompt = (
        "You are a careful family historian for 'Yaadon Ka Safar'. "
        "Extract structured timeline information ONLY from the supplied family memories. "
        "Return ONLY valid JSON with keys: "
        '{"people": [string], "places": [string], "dates": [string], '
        '"events": [{"year": string, "title": string, "detail": string, "people": [string], "place": string}]}. '
        "NEVER invent people, dates, or events not explicitly stated in the supplied memories."
    )
    user_prompt = "\n\n".join(blocks)
    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.1,
        max_tokens=900,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
    )
    parsed = _parse_json_object(result["content"])

    def _clean_str_list(val: Any, limit: int = 24) -> List[str]:
        if not isinstance(val, list):
            return []
        seen: list[str] = []
        for item in val:
            s = str(item).strip()[:80]
            if s and s not in seen:
                seen.append(s)
        return seen[:limit]

    raw_events = parsed.get("events") if isinstance(parsed.get("events"), list) else []
    events = []
    for ev in raw_events[:20]:
        if not isinstance(ev, dict):
            continue
        events.append({
            "year": str(ev.get("year") or "").strip()[:32],
            "title": str(ev.get("title") or "").strip()[:140],
            "detail": str(ev.get("detail") or "").strip()[:320],
            "people": _clean_str_list(ev.get("people"), 8),
            "place": str(ev.get("place") or "").strip()[:100],
        })

    return {
        "people": _clean_str_list(parsed.get("people")),
        "places": _clean_str_list(parsed.get("places")),
        "dates": _clean_str_list(parsed.get("dates")),
        "events": events,
        "model": result["model"],
    }


async def answer_family_question(
    question: str,
    context_items: List[dict],
    family_tree_summary: str = "",
    *,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
) -> Dict[str, str]:
    """Answer a family history question grounded strictly in retrieved memories and family tree records."""
    context_blocks = []
    for idx, item in enumerate(context_items, start=1):
        context_blocks.append(
            f"[Memory {idx}]\n"
            f"Title: {item['title']}\n"
            f"Storyteller: {item.get('member_name') or 'Unknown'}\n"
            f"Date: {item['memory_date']}\n"
            f"Story/Transcript: {item['content']}\n"
        )

    joined_context = "\n".join(context_blocks) if context_blocks else "No matching story memories found."
    tree_section = (
        f"Saved Family Tree & Relationships:\n{family_tree_summary}\n\n"
        if family_tree_summary.strip()
        else ""
    )

    system_prompt = (
        "You are the respectful family history assistant for 'Yaadon Ka Safar'. "
        "STRICT RULES:\n"
        "1. Answer ONLY using facts explicitly stated in the provided saved family tree records and saved family memories.\n"
        "2. If the provided records do not contain enough information to answer, clearly say that this information is not available in the saved family archive.\n"
        "3. NEVER guess, speculate, or invent family relationships, counts, dates, or historical details.\n"
        "4. Reply in the same language as the user's question (Hindi, English, or other Indic language).\n"
        "5. Mention the memory title, member name, or recorded relationship when answering."
    )
    user_prompt = (
        f"{tree_section}"
        f"Saved Family Memories:\n{joined_context}\n\n"
        f"User Question: {question.strip()}"
    )

    return await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.1,
        max_tokens=550,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
    )


async def generate_photo_story(
    *,
    title: str = "",
    notes: str = "",
    people: Optional[List[str]] = None,
    event_name: str = "",
    location: str = "",
    photo_date: str = "",
    generation: str = "",
    extracted_text: str = "",
    language_code: str = "en-IN",
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Generate a warm title, concise caption, and archival photo story strictly from provided details."""
    context_lines = [
        f"Title hint: {title}" if title.strip() else "",
        f"People shown: {', '.join(people)}" if people else "",
        f"Event/occasion: {event_name}" if event_name.strip() else "",
        f"Location: {location}" if location.strip() else "",
        f"Date: {photo_date}" if photo_date.strip() else "",
        f"Generation: {generation}" if generation.strip() else "",
        f"Family notes / voice description:\n{notes.strip()}" if notes.strip() else "",
        f"Extracted document text:\n{extracted_text.strip()[:2500]}" if extracted_text.strip() else "",
    ]
    joined = "\n".join([line for line in context_lines if line]).strip()
    if not joined:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add a title, voice note, people, event, or extracted text so Sarvam 105B can craft a grounded photo story.",
        )

    system_prompt = (
        "You are a warm, truthful family archivist for 'Yaadon Ka Safar'. "
        "Return ONLY valid JSON with keys: "
        '{"title": string, "caption": string, "story": string}. '
        "STRICT RULES:\n"
        "1. Base every single detail ONLY on the supplied family notes, metadata, or document text.\n"
        "2. NEVER invent names, dates, places, visual details, relationships, or events not given.\n"
        "3. 'caption' should be 1 warm sentence. 'story' should be 1 to 2 heartfelt archival paragraphs.\n"
        "4. Write in the exact language specified by the language code (e.g., hi-IN = Hindi in Devanagari, en-IN = English)."
    )
    user_prompt = f"Target language code: {language_code}\n\nProvided photo details:\n{joined}"

    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.2,
        max_tokens=650,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
    )
    parsed = _parse_json_object(result["content"])
    return {
        "title": str(parsed.get("title") or title).strip()[:160],
        "caption": str(parsed.get("caption") or "").strip()[:400],
        "story": str(parsed.get("story") or result["content"]).strip()[:3000],
        "model": result["model"],
    }


async def search_gallery_natural_language(
    query: str,
    catalog: List[dict],
    *,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Use Sarvam 105B to match natural-language questions against real gallery item metadata."""
    if not catalog:
        return {"matched_ids": [], "explanation": "Your gallery has no saved items yet.", "model": ""}

    compact_rows = []
    for item in catalog[:60]:
        compact_rows.append(
            f"ID={item.get('id')} | Title={item.get('title')} | People={item.get('people', '')} | "
            f"Event={item.get('event', '')} | Date={item.get('date', '')} | "
            f"Place={item.get('location', '')} | Gen={item.get('generation', '')} | "
            f"Type={item.get('type', 'photo')} | Note={str(item.get('text', ''))[:180]}"
        )

    system_prompt = (
        "You are a precise search assistant for the 'Yaadon Ka Safar' family gallery. "
        "Return ONLY valid JSON with keys: "
        '{"matched_ids": [string], "explanation": string}. '
        "Return ONLY IDs from the supplied catalog that clearly match the user's request. "
        "If none match, return an empty list and clearly state that no matching photo was found. "
        "NEVER invent IDs or facts."
    )
    user_prompt = f"User search request: {query.strip()}\n\nGallery catalog:\n" + "\n".join(compact_rows)
    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.05,
        max_tokens=400,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
    )
    parsed = _parse_json_object(result["content"])
    valid_ids = {str(item.get("id")) for item in catalog if item.get("id")}
    raw_ids = parsed.get("matched_ids") if isinstance(parsed.get("matched_ids"), list) else []
    matched = [str(x) for x in raw_ids if str(x) in valid_ids]
    return {
        "matched_ids": matched,
        "explanation": str(parsed.get("explanation") or "").strip()[:400],
        "model": result["model"],
    }


async def generate_story_chapters(
    *,
    text: str,
    title: str = "",
    duration_sec: int = 0,
    language_code: str = "en-IN",
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Divide a long family memory or transcript into meaningful sequential chapters."""
    cleaned = text.strip()
    if len(cleaned) < 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add more story text or transcript content before generating chapters.",
        )

    system_prompt = (
        "You are a careful family archivist for 'Yaadon Ka Safar'. "
        "Divide the provided family story into 2 to 6 logical chapters in chronological/narrative order. "
        "Return ONLY valid JSON with key: "
        '{"chapters": [{"title": string, "timestamp_hint": string, "summary": string, "excerpt": string}]}. '
        "STRICT RULES:\n"
        "1. Preserve exact facts, people, places, and quotes from the text.\n"
        "2. NEVER invent details or events not present in the source.\n"
        "3. Write chapter titles and summaries in the target language code.\n"
        "4. If duration_sec > 0, estimate proportional MM:SS timestamp_hint ranges (e.g. '0:00 - 1:15'); otherwise use 'Part 1', 'Part 2', etc."
    )
    user_prompt = (
        f"Title: {title or 'Untitled memory'}\n"
        f"Duration seconds: {duration_sec}\n"
        f"Target language code: {language_code}\n\n"
        f"Source text:\n{cleaned[:12000]}"
    )
    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.15,
        max_tokens=900,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
    )
    parsed = _parse_json_object(result["content"])
    raw_chapters = parsed.get("chapters") if isinstance(parsed.get("chapters"), list) else []
    chapters = []
    for idx, ch in enumerate(raw_chapters[:8], start=1):
        if not isinstance(ch, dict):
            continue
        ch_title = str(ch.get("title") or f"Chapter {idx}").strip()[:140]
        chapters.append({
            "title": ch_title,
            "timestamp_hint": str(ch.get("timestamp_hint") or f"Part {idx}").strip()[:48],
            "summary": str(ch.get("summary") or "").strip()[:400],
            "excerpt": str(ch.get("excerpt") or "").strip()[:300],
        })
    return {"chapters": chapters, "model": result["model"]}


async def extract_memory_highlights(
    *,
    text: str,
    title: str = "",
    language_code: str = "en-IN",
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Extract notable moments, direct quotations, people, dates, and places strictly from a memory."""
    cleaned = text.strip()
    if len(cleaned) < 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add story or transcript text before extracting highlights.",
        )

    system_prompt = (
        "You are a careful family historian for 'Yaadon Ka Safar'. "
        "Extract key highlights ONLY from the provided memory text. "
        "Return ONLY valid JSON with keys: "
        '{"highlights": [string], "quotes": [string], "people": [string], "dates": [string], "places": [string]}. '
        "STRICT RULES:\n"
        "1. NEVER invent quotes, names, dates, or places not present in the source.\n"
        "2. Quotes must be short exact lines or faithful snippets from the memory.\n"
        "3. Return up to 5 items per list. Write highlights in the target language code."
    )
    user_prompt = (
        f"Title: {title or 'Untitled memory'}\n"
        f"Target language code: {language_code}\n\n"
        f"Memory text:\n{cleaned[:12000]}"
    )
    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.1,
        max_tokens=700,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
    )
    parsed = _parse_json_object(result["content"])

    def _clean(key: str, limit: int = 8) -> List[str]:
        val = parsed.get(key)
        if not isinstance(val, list):
            return []
        out: List[str] = []
        for item in val:
            s = str(item).strip()[:280]
            if s and s not in out:
                out.append(s)
        return out[:limit]

    return {
        "highlights": _clean("highlights", 6),
        "quotes": _clean("quotes", 5),
        "people": _clean("people", 12),
        "dates": _clean("dates", 8),
        "places": _clean("places", 8),
        "model": result["model"],
    }


async def discover_story_gaps(
    *,
    text: str,
    title: str = "",
    metadata_note: str = "",
    language_code: str = "en-IN",
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Identify missing archival context and suggest thoughtful follow-up questions to ask relatives."""
    cleaned = text.strip()
    if len(cleaned) < 5 and not metadata_note.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add some story details before checking for missing information.",
        )

    system_prompt = (
        "You are a warm, respectful family archivist for 'Yaadon Ka Safar'. "
        "Review the saved family memory and suggest what helpful context is missing and what questions "
        "the family could gently ask elders next time they call. "
        "Return ONLY valid JSON with keys: "
        '{"missing_details": [string], "follow_up_questions": [string]}. '
        "Include 3 to 5 clear, specific missing details (e.g., exact year, neighborhood, who took the photo, names of people) "
        "and 3 to 5 warm follow-up questions. NEVER invent facts as if they already happened. "
        "Write in the target language code."
    )
    user_prompt = (
        f"Title: {title or 'Untitled memory'}\n"
        f"Metadata: {metadata_note}\n"
        f"Target language code: {language_code}\n\n"
        f"Memory text:\n{cleaned[:10000]}"
    )
    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.25,
        max_tokens=600,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
    )
    parsed = _parse_json_object(result["content"])

    def _clean(key: str) -> List[str]:
        val = parsed.get(key)
        if not isinstance(val, list):
            return []
        return [str(x).strip()[:280] for x in val if str(x).strip()][:6]

    return {
        "missing_details": _clean("missing_details"),
        "follow_up_questions": _clean("follow_up_questions"),
        "model": result["model"],
    }


async def discover_family_connections(
    *,
    memories: List[dict],
    known_members: List[dict],
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Suggest people and relationship mentions grounded strictly in saved family memories."""
    if not memories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one saved memory before discovering family connections.",
        )

    mem_blocks = []
    for idx, mem in enumerate(memories[:25], start=1):
        mem_blocks.append(
            f"[Story {idx}] Title: {mem.get('title', '')} | Storyteller: {mem.get('member_name', '')} | "
            f"Year: {mem.get('year', '')}\nText: {str(mem.get('text', ''))[:500]}"
        )
    member_list = ", ".join(
        f"{m.get('name', '')} ({m.get('relation', 'relative')})" for m in known_members[:40]
    )

    system_prompt = (
        "You are a careful genealogist for 'Yaadon Ka Safar'. "
        "Identify relationships and recurring connections explicitly mentioned across the saved family stories. "
        "Return ONLY valid JSON with key: "
        '{"connections": [{"person_a": string, "relationship": string, "person_b": string, "source_title": string, "evidence": string}]}. '
        "STRICT RULES:\n"
        "1. ONLY report relationships explicitly stated or strongly evidenced in the supplied texts.\n"
        "2. Always include the exact source_title from the stories.\n"
        "3. If no clear relationships are mentioned, return an empty list. NEVER invent family members."
    )
    user_prompt = (
        f"Known family tree members: {member_list or 'None listed yet'}\n\n"
        "Saved stories:\n" + "\n\n".join(mem_blocks)
    )
    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.1,
        max_tokens=800,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
    )
    parsed = _parse_json_object(result["content"])
    raw = parsed.get("connections") if isinstance(parsed.get("connections"), list) else []
    connections = []
    for item in raw[:12]:
        if not isinstance(item, dict):
            continue
        connections.append({
            "person_a": str(item.get("person_a") or "").strip()[:100],
            "relationship": str(item.get("relationship") or "").strip()[:100],
            "person_b": str(item.get("person_b") or "").strip()[:100],
            "source_title": str(item.get("source_title") or "").strip()[:160],
            "evidence": str(item.get("evidence") or "").strip()[:280],
        })
    return {"connections": [c for c in connections if c["person_a"] and c["relationship"]], "model": result["model"]}


async def generate_family_quiz(
    *,
    memories: List[dict],
    language_code: str = "en-IN",
    count: int = 5,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Generate an interactive multiple-choice family story quiz strictly from saved memories."""
    if not memories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Save at least one family memory before generating a Family Story Quiz.",
        )

    safe_count = max(1, min(count, 8))
    blocks = []
    for idx, mem in enumerate(memories[:20], start=1):
        blocks.append(
            f"[Memory {idx}] Title: {mem.get('title', '')} | Storyteller: {mem.get('member_name', '')} | "
            f"Year: {mem.get('year', '')} | Place: {mem.get('location', '')}\n"
            f"Text: {str(mem.get('text', ''))[:550]}"
        )

    system_prompt = (
        "You are a warm family storyteller creating a fun, accurate trivia quiz for 'Yaadon Ka Safar'. "
        f"Create up to {safe_count} multiple-choice questions based STRICTLY on facts explicitly stated in the saved memories. "
        "Return ONLY valid JSON with key: "
        '{"questions": [{"question": string, "options": [string, string, string, string], "correct_index": number, "explanation": string, "source_title": string}]}. '
        "STRICT RULES:\n"
        "1. Every question must have a clear, verifiable answer in the supplied memories.\n"
        "2. correct_index must be 0, 1, 2, or 3 matching the exact right option.\n"
        "3. Cite source_title honestly. NEVER fabricate family facts.\n"
        "4. Write in the target language code."
    )
    user_prompt = f"Target language code: {language_code}\n\nSaved memories:\n" + "\n\n".join(blocks)
    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.25,
        max_tokens=1000,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
    )
    parsed = _parse_json_object(result["content"])
    raw_q = parsed.get("questions") if isinstance(parsed.get("questions"), list) else []
    questions = []
    for item in raw_q[:safe_count]:
        if not isinstance(item, dict):
            continue
        options = item.get("options")
        if not isinstance(options, list) or len(options) < 2:
            continue
        clean_opts = [str(o).strip()[:160] for o in options[:4]]
        try:
            correct_idx = int(item.get("correct_index", 0))
        except (TypeError, ValueError):
            correct_idx = 0
        if correct_idx < 0 or correct_idx >= len(clean_opts):
            correct_idx = 0
        questions.append({
            "question": str(item.get("question") or "").strip()[:280],
            "options": clean_opts,
            "correct_index": correct_idx,
            "explanation": str(item.get("explanation") or "").strip()[:320],
            "source_title": str(item.get("source_title") or "").strip()[:160],
        })
    return {"questions": [q for q in questions if q["question"]], "model": result["model"]}


async def ask_single_memory(
    *,
    title: str,
    member_name: str,
    memory_date: str,
    location: str,
    text: str,
    question: str,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Answer a question strictly grounded in one individual family memory."""
    cleaned_q = question.strip()
    if len(cleaned_q) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a question about this memory.",
        )

    system_prompt = (
        "You are the careful family archivist for 'Yaadon Ka Safar'. "
        "Answer the user's question ONLY using facts stated in this single memory. "
        "If the memory does not contain the answer, clearly say that this detail is not mentioned in this story. "
        "NEVER invent facts, names, dates, or events. Reply in the same language as the user's question."
    )
    user_prompt = (
        f"Memory title: {title}\n"
        f"Storyteller: {member_name or 'Unknown'}\n"
        f"Date: {memory_date or 'Unknown'}\n"
        f"Location: {location or 'Unknown'}\n\n"
        f"Story & transcript:\n{text[:12000]}\n\n"
        f"Question: {cleaned_q}"
    )
    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.1,
        max_tokens=450,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
    )
    return {"answer": result["content"], "model": result["model"]}

