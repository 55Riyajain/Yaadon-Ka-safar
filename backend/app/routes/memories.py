import json
from datetime import date
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.family import FamilyMember
from app.models.memory import Memory
from app.models.sarvam import ConsentRecord, MemoryArtifact
from app.models.user import User
from app.schemas.memory import (
    AudioUploadResponse,
    MemoryArtifactResponse,
    MemoryResponse,
    MemoryTranslateRequest,
    MemoryUpdate,
    NarrateRequest,
    StandaloneStoryRequest,
    StandaloneStoryResponse,
    StandaloneTranscribeResponse,
    StoryGenerateRequest,
)
from app.services import sarvam_prism, sarvam_translate
from app.services.sarvam_stt import transcribe_audio
from app.services.sarvam_tts import synthesize_narration
from app.services.story_generator import generate_family_story
from app.utils.config import get_settings
from app.utils.dependencies import get_current_user, require_user_family
from app.utils.storage import (
    build_storage_path,
    delete_audio_file,
    download_audio_bytes,
    get_audio_url,
    upload_audio_bytes,
    validate_audio_upload,
)

router = APIRouter(prefix="/api/memories", tags=["Memories & Library"])


def _safe_parse_json_list(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(item) for item in parsed if str(item).strip()]
    except Exception:
        pass
    return []


def _safe_parse_json_dict(raw: Optional[str]) -> Optional[Dict[str, Any]]:
    if not raw:
        return None
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        pass
    return None


def _save_artifact(
    db: Session,
    *,
    family_id: str,
    memory_id: str,
    user_id: Optional[str],
    artifact_type: str,
    source_service: str,
    source_model: Optional[str] = None,
    language_code: Optional[str] = None,
    content_text: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
    storage_path: Optional[str] = None,
    media_url: Optional[str] = None,
) -> MemoryArtifact:
    artifact = MemoryArtifact(
        family_id=family_id,
        memory_id=memory_id,
        created_by_user_id=user_id,
        artifact_type=artifact_type,
        language_code=language_code,
        content_text=content_text,
        metadata_json=json.dumps(metadata) if metadata else None,
        storage_path=storage_path,
        media_url=media_url,
        source_service=source_service,
        source_model=source_model,
    )
    db.add(artifact)
    return artifact


async def serialize_memory(memory: Memory, refresh_urls: bool = True) -> MemoryResponse:
    original_url = memory.original_audio_url
    narrated_url = memory.narrated_audio_url

    if refresh_urls:
        if memory.original_audio_path:
            original_url = await get_audio_url(memory.original_audio_path)
        if memory.narrated_audio_path:
            narrated_url = await get_audio_url(memory.narrated_audio_path)

    return MemoryResponse(
        id=memory.id,
        family_id=memory.family_id,
        family_member_id=memory.family_member_id,
        family_member_name=memory.family_member.name if memory.family_member else None,
        family_member_relation=memory.family_member.relation if memory.family_member else None,
        recorded_by_user_id=memory.recorded_by_user_id,
        title=memory.title,
        description=memory.description,
        language=memory.language,
        category=memory.category,
        location=memory.location,
        memory_date=memory.memory_date,
        original_audio_url=original_url,
        narrated_audio_url=narrated_url,
        transcript=memory.transcript,
        generated_story=memory.generated_story,
        duration_sec=memory.duration_sec,
        is_favorite=memory.is_favorite,
        ai_category=memory.ai_category,
        ai_tags=_safe_parse_json_list(memory.ai_tags),
        sensitivity_level=memory.sensitivity_level,
        requires_review=bool(memory.requires_review),
        has_recording_consent=bool(memory.has_recording_consent),
        voice_cloning_consent=bool(memory.voice_cloning_consent),
        created_at=memory.created_at,
        updated_at=memory.updated_at,
    )


def _get_owned_memory(memory_id: str, family_id: str, db: Session) -> Memory:
    memory = (
        db.query(Memory)
        .options(joinedload(Memory.family_member))
        .filter(Memory.id == memory_id, Memory.family_id == family_id)
        .first()
    )
    if not memory:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Memory not found.",
        )
    return memory


def _validate_member(member_id: Optional[str], family_id: str, db: Session) -> Optional[FamilyMember]:
    if not member_id:
        return None
    member = (
        db.query(FamilyMember)
        .filter(FamilyMember.id == member_id, FamilyMember.family_id == family_id)
        .first()
    )
    if not member:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected family member does not belong to your family space.",
        )
    return member


@router.get("", response_model=List[MemoryResponse])
async def list_memories(
    q: Optional[str] = Query(default=None, max_length=200),
    member_id: Optional[str] = Query(default=None),
    language: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    favorite: Optional[bool] = Query(default=None),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Memory)
        .options(joinedload(Memory.family_member))
        .filter(Memory.family_id == family_id)
    )

    if member_id:
        query = query.filter(Memory.family_member_id == member_id)
    if language:
        query = query.filter(Memory.language == language)
    if category:
        query = query.filter(Memory.category == category)
    if favorite is not None:
        query = query.filter(Memory.is_favorite == favorite)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Memory.title.ilike(pattern),
                Memory.description.ilike(pattern),
                Memory.transcript.ilike(pattern),
                Memory.generated_story.ilike(pattern),
                Memory.location.ilike(pattern),
                Memory.ai_tags.ilike(pattern),
            )
        )

    items = query.order_by(Memory.memory_date.desc(), Memory.created_at.desc()).all()
    return [await serialize_memory(m) for m in items]


def _validate_workspace_audio_path(raw_path: Optional[str], family_id: str) -> Optional[str]:
    """Ensure pre-uploaded storage paths strictly belong to this family workspace."""
    if not raw_path or not raw_path.strip():
        return None
    cleaned = raw_path.strip()
    expected_prefix = f"{family_id}/original/"
    if (
        cleaned.startswith("/")
        or "\\" in cleaned
        or ".." in cleaned
        or not cleaned.startswith(expected_prefix)
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid audio storage path for this family workspace.",
        )
    return cleaned


@router.post("/upload-audio", response_model=AudioUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_memory_audio(
    audio_file: UploadFile = File(...),
    family_id: str = Depends(require_user_family),
):
    """Validate and securely upload an audio file to Supabase Storage for the active workspace."""
    audio_bytes, ext, mime_type = await validate_audio_upload(audio_file)
    storage_path = build_storage_path(family_id, "original", ext)
    audio_url = await upload_audio_bytes(storage_path, audio_bytes, mime_type)
    return AudioUploadResponse(
        storage_path=storage_path,
        audio_url=audio_url,
        mime_type=mime_type,
        size_bytes=len(audio_bytes),
        filename=audio_file.filename or f"recording{ext}",
    )


@router.post("/transcribe", response_model=StandaloneTranscribeResponse)
async def transcribe_memory_audio_preview(
    audio_file: UploadFile = File(...),
    language_code: str = Form(default="hi-IN"),
    mode: str = Form(default="transcribe"),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Transcribe recorded or uploaded family audio using Sarvam Saaras before saving."""
    audio_bytes, ext, mime_type = await validate_audio_upload(audio_file)
    stt_result = await transcribe_audio(
        audio_bytes=audio_bytes,
        filename=audio_file.filename or f"memory{ext}",
        content_type=mime_type,
        language_code=language_code,
        mode=mode if mode in {"transcribe", "translate", "verbatim", "translit", "codemix"} else "transcribe",
        db=db,
        user_id=current_user.id,
        family_id=family_id,
    )
    transcript = (stt_result.get("transcript") or "").strip()
    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No speech could be detected in this audio clip. Please try a clearer recording.",
        )
    return StandaloneTranscribeResponse(
        transcript=transcript,
        language_code=stt_result.get("language_code") or language_code,
        model=stt_result.get("model") or get_settings().SARVAM_STT_MODEL,
    )


@router.post("/generate-story", response_model=StandaloneStoryResponse)
async def generate_memory_story_preview(
    payload: StandaloneStoryRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Turn a transcript into a readable family story using Sarvam 105B without inventing facts."""
    result = await generate_family_story(
        transcript=payload.transcript,
        title=(payload.title or "Untitled family memory").strip(),
        member_name=payload.member_name.strip() if payload.member_name else None,
        language_code=payload.language_code or "hi-IN",
        db=db,
        user_id=current_user.id,
        family_id=family_id,
    )
    story_text = (result.get("content") or "").strip()
    return StandaloneStoryResponse(
        story_text=story_text,
        content=story_text,
        model=result.get("model") or get_settings().SARVAM_LLM_MODEL,
        language_code=payload.language_code or "hi-IN",
    )


@router.post("/record", response_model=MemoryResponse, status_code=status.HTTP_201_CREATED)
async def record_memory(
    title: str = Form(..., min_length=2, max_length=200),
    description: Optional[str] = Form(default=None),
    family_member_id: Optional[str] = Form(default=None),
    language: str = Form(default="hi-IN"),
    category: str = Form(default="Childhood"),
    location: Optional[str] = Form(default=None),
    event_date: Optional[date] = Form(default=None),
    memory_date: Optional[date] = Form(default=None),
    transcript: Optional[str] = Form(default=None),
    story_text: Optional[str] = Form(default=None),
    generated_story: Optional[str] = Form(default=None),
    original_audio_path: Optional[str] = Form(default=None),
    duration_sec: int = Form(default=0, ge=0),
    has_recording_consent: bool = Form(default=False),
    voice_cloning_consent: bool = Form(default=False),
    auto_transcribe: bool = Form(default=False),
    auto_story: bool = Form(default=False),
    auto_narrate: bool = Form(default=False),
    auto_classify: bool = Form(default=False),
    audio_file: Optional[UploadFile] = File(default=None),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Save a recorded, uploaded, or written family memory with optional Sarvam AI processing."""
    member = _validate_member(family_member_id or None, family_id, db)

    saved_audio_path: Optional[str] = None
    saved_audio_url: Optional[str] = None
    narrated_audio_path: Optional[str] = None
    narrated_audio_url: Optional[str] = None
    final_transcript = transcript.strip() if transcript and transcript.strip() else None
    final_story = (story_text or generated_story or "").strip() or None
    ai_artifacts_to_save: list[dict[str, Any]] = []

    if audio_file is not None:
        audio_bytes, ext, mime_type = await validate_audio_upload(audio_file)
        saved_audio_path = build_storage_path(family_id, "original", ext)
        saved_audio_url = await upload_audio_bytes(saved_audio_path, audio_bytes, mime_type)

        if auto_transcribe and not final_transcript:
            stt_result = await transcribe_audio(
                audio_bytes=audio_bytes,
                filename=audio_file.filename or f"memory{ext}",
                content_type=mime_type,
                language_code=language,
                db=db,
                user_id=current_user.id,
                family_id=family_id,
            )
            final_transcript = (stt_result.get("transcript") or "").strip() or None
            if final_transcript:
                ai_artifacts_to_save.append({
                    "artifact_type": "transcript",
                    "language_code": stt_result.get("language_code") or language,
                    "content_text": final_transcript,
                    "source_service": "saaras",
                    "source_model": stt_result.get("model"),
                })
    elif original_audio_path:
        saved_audio_path = _validate_workspace_audio_path(original_audio_path, family_id)
        if saved_audio_path:
            saved_audio_url = await get_audio_url(saved_audio_path)

    if auto_story and not final_story and final_transcript:
        story_result = await generate_family_story(
            transcript=final_transcript,
            title=title.strip(),
            member_name=member.name if member else None,
            language_code=language,
            db=db,
            user_id=current_user.id,
            family_id=family_id,
        )
        final_story = (story_result.get("content") or "").strip() or None
        if final_story:
            ai_artifacts_to_save.append({
                "artifact_type": "story",
                "language_code": language,
                "content_text": final_story,
                "source_service": "sarvam_105b",
                "source_model": story_result.get("model"),
            })

    if auto_narrate and (final_story or final_transcript):
        text_to_read = final_story or final_transcript or ""
        wav_bytes, wav_mime, speaker = await synthesize_narration(
            text=text_to_read,
            language_code=language,
            db=db,
            user_id=current_user.id,
            family_id=family_id,
        )
        narrated_audio_path = build_storage_path(family_id, "narrated", ".wav")
        narrated_audio_url = await upload_audio_bytes(narrated_audio_path, wav_bytes, wav_mime)
        ai_artifacts_to_save.append({
            "artifact_type": "narration",
            "language_code": language,
            "storage_path": narrated_audio_path,
            "media_url": narrated_audio_url,
            "source_service": "bulbul",
            "source_model": get_settings().SARVAM_TTS_MODEL,
            "metadata": {"speaker": speaker},
        })

    resolved_date = event_date or memory_date or date.today()
    memory = Memory(
        family_id=family_id,
        family_member_id=member.id if member else None,
        recorded_by_user_id=current_user.id,
        title=title.strip(),
        description=description.strip() if description and description.strip() else None,
        language=language.strip(),
        category=category.strip(),
        location=location.strip() if location and location.strip() else None,
        memory_date=resolved_date,
        original_audio_path=saved_audio_path,
        original_audio_url=saved_audio_url,
        narrated_audio_path=narrated_audio_path,
        narrated_audio_url=narrated_audio_url,
        transcript=final_transcript,
        generated_story=final_story,
        duration_sec=duration_sec,
        has_recording_consent=has_recording_consent,
        voice_cloning_consent=voice_cloning_consent,
    )
    db.add(memory)
    db.flush()

    if has_recording_consent:
        db.add(
            ConsentRecord(
                family_id=family_id,
                memory_id=memory.id,
                granted_by_user_id=current_user.id,
                consent_type="sensitive_recording",
                subject_name=member.name if member else current_user.full_name,
                granted=True,
                consent_note="Confirmed during memory recording.",
            )
        )
    if voice_cloning_consent:
        db.add(
            ConsentRecord(
                family_id=family_id,
                memory_id=memory.id,
                granted_by_user_id=current_user.id,
                consent_type="voice_cloning",
                subject_name=member.name if member else current_user.full_name,
                granted=True,
                consent_note="Confirmed during memory recording.",
            )
        )

    for art in ai_artifacts_to_save:
        _save_artifact(
            db,
            family_id=family_id,
            memory_id=memory.id,
            user_id=current_user.id,
            **art,
        )

    db.commit()
    db.refresh(memory)

    if auto_classify and (final_transcript or final_story or description):
        try:
            await classify_saved_memory(memory.id, current_user=current_user, family_id=family_id, db=db)
        except HTTPException:
            pass

    memory = _get_owned_memory(memory.id, family_id, db)
    return await serialize_memory(memory, refresh_urls=False)


@router.get("/{memory_id}", response_model=MemoryResponse)
async def get_memory_details(
    memory_id: str,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory)


@router.get("/{memory_id}/artifacts", response_model=List[MemoryArtifactResponse])
async def list_memory_artifacts(
    memory_id: str,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Return transcripts, stories, translations, narrations, OCR, and AI metadata separately."""
    _get_owned_memory(memory_id, family_id, db)
    rows = (
        db.query(MemoryArtifact)
        .filter(MemoryArtifact.memory_id == memory_id, MemoryArtifact.family_id == family_id)
        .order_by(MemoryArtifact.created_at.desc())
        .all()
    )
    results = []
    for row in rows:
        media_url = row.media_url
        if row.storage_path:
            media_url = await get_audio_url(row.storage_path)
        results.append(
            MemoryArtifactResponse(
                id=row.id,
                memory_id=row.memory_id,
                artifact_type=row.artifact_type,
                language_code=row.language_code,
                content_text=row.content_text,
                metadata=_safe_parse_json_dict(row.metadata_json),
                media_url=media_url,
                source_service=row.source_service,
                source_model=row.source_model,
                created_at=row.created_at,
            )
        )
    return results


@router.post("", response_model=MemoryResponse, status_code=status.HTTP_201_CREATED)
async def create_memory(
    title: str = Form(..., min_length=2, max_length=200),
    description: Optional[str] = Form(default=None),
    family_member_id: Optional[str] = Form(default=None),
    language: str = Form(default="hi-IN"),
    category: str = Form(default="Family"),
    location: Optional[str] = Form(default=None),
    memory_date: Optional[date] = Form(default=None),
    transcript: Optional[str] = Form(default=None),
    duration_sec: int = Form(default=0, ge=0),
    has_recording_consent: bool = Form(default=False),
    voice_cloning_consent: bool = Form(default=False),
    auto_transcribe: bool = Form(default=False),
    auto_story: bool = Form(default=False),
    auto_narrate: bool = Form(default=False),
    auto_classify: bool = Form(default=False),
    audio_file: Optional[UploadFile] = File(default=None),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    member = _validate_member(family_member_id, family_id, db)

    original_audio_path = None
    original_audio_url = None
    narrated_audio_path = None
    narrated_audio_url = None
    final_transcript = transcript.strip() if transcript and transcript.strip() else None
    generated_story = None
    ai_artifacts_to_save: list[dict[str, Any]] = []

    if audio_file is not None:
        audio_bytes, ext, mime_type = await validate_audio_upload(audio_file)
        original_audio_path = build_storage_path(family_id, "original", ext)
        original_audio_url = await upload_audio_bytes(original_audio_path, audio_bytes, mime_type)

        if auto_transcribe and not final_transcript:
            stt_result = await transcribe_audio(
                audio_bytes=audio_bytes,
                filename=f"memory{ext}",
                content_type=mime_type,
                language_code=language,
                db=db,
                user_id=current_user.id,
                family_id=family_id,
            )
            final_transcript = stt_result["transcript"] or None
            if final_transcript:
                ai_artifacts_to_save.append({
                    "artifact_type": "transcript",
                    "language_code": stt_result.get("language_code") or language,
                    "content_text": final_transcript,
                    "source_service": "saaras",
                    "source_model": stt_result.get("model"),
                })

    if auto_story and final_transcript:
        story_result = await generate_family_story(
            transcript=final_transcript,
            title=title.strip(),
            member_name=member.name if member else None,
            language_code=language,
            db=db,
            user_id=current_user.id,
            family_id=family_id,
        )
        generated_story = story_result["content"]
        ai_artifacts_to_save.append({
            "artifact_type": "story",
            "language_code": language,
            "content_text": generated_story,
            "source_service": "sarvam_105b",
            "source_model": story_result.get("model"),
        })

    if auto_narrate and (generated_story or final_transcript):
        text_to_read = generated_story or final_transcript or ""
        wav_bytes, wav_mime, speaker = await synthesize_narration(
            text=text_to_read,
            language_code=language,
            db=db,
            user_id=current_user.id,
            family_id=family_id,
        )
        narrated_audio_path = build_storage_path(family_id, "narrated", ".wav")
        narrated_audio_url = await upload_audio_bytes(narrated_audio_path, wav_bytes, wav_mime)
        ai_artifacts_to_save.append({
            "artifact_type": "narration",
            "language_code": language,
            "storage_path": narrated_audio_path,
            "media_url": narrated_audio_url,
            "source_service": "bulbul",
            "source_model": get_settings().SARVAM_TTS_MODEL,
            "metadata": {"speaker": speaker},
        })

    memory = Memory(
        family_id=family_id,
        family_member_id=member.id if member else None,
        recorded_by_user_id=current_user.id,
        title=title.strip(),
        description=description.strip() if description else None,
        language=language.strip(),
        category=category.strip(),
        location=location.strip() if location else None,
        memory_date=memory_date or date.today(),
        original_audio_path=original_audio_path,
        original_audio_url=original_audio_url,
        narrated_audio_path=narrated_audio_path,
        narrated_audio_url=narrated_audio_url,
        transcript=final_transcript,
        generated_story=generated_story,
        duration_sec=duration_sec,
        has_recording_consent=has_recording_consent,
        voice_cloning_consent=voice_cloning_consent,
    )
    db.add(memory)
    db.flush()

    if has_recording_consent:
        db.add(
            ConsentRecord(
                family_id=family_id,
                memory_id=memory.id,
                granted_by_user_id=current_user.id,
                consent_type="sensitive_recording",
                subject_name=member.name if member else current_user.full_name,
                granted=True,
                consent_note="Confirmed during memory recording.",
            )
        )
    if voice_cloning_consent:
        db.add(
            ConsentRecord(
                family_id=family_id,
                memory_id=memory.id,
                granted_by_user_id=current_user.id,
                consent_type="voice_cloning",
                subject_name=member.name if member else current_user.full_name,
                granted=True,
                consent_note="Confirmed during memory recording.",
            )
        )

    for art in ai_artifacts_to_save:
        _save_artifact(
            db,
            family_id=family_id,
            memory_id=memory.id,
            user_id=current_user.id,
            **art,
        )

    db.commit()
    db.refresh(memory)

    if auto_classify and (final_transcript or description):
        try:
            await classify_saved_memory(memory.id, current_user=current_user, family_id=family_id, db=db)
        except HTTPException:
            pass

    memory = _get_owned_memory(memory.id, family_id, db)
    return await serialize_memory(memory, refresh_urls=False)


@router.put("/{memory_id}", response_model=MemoryResponse)
async def update_memory(
    memory_id: str,
    payload: MemoryUpdate,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    memory = _get_owned_memory(memory_id, family_id, db)

    if payload.family_member_id is not None:
        member = _validate_member(payload.family_member_id or None, family_id, db)
        memory.family_member_id = member.id if member else None
    if payload.title is not None:
        memory.title = payload.title.strip()
    if payload.description is not None:
        memory.description = payload.description.strip() or None
    if payload.language is not None:
        memory.language = payload.language.strip()
    if payload.category is not None:
        memory.category = payload.category.strip()
    if payload.location is not None:
        memory.location = payload.location.strip() or None
    if payload.memory_date is not None:
        memory.memory_date = payload.memory_date
    if payload.transcript is not None:
        memory.transcript = payload.transcript.strip() or None
    if payload.generated_story is not None:
        memory.generated_story = payload.generated_story.strip() or None
    if payload.duration_sec is not None:
        memory.duration_sec = payload.duration_sec
    if payload.is_favorite is not None:
        memory.is_favorite = payload.is_favorite
    if payload.has_recording_consent is not None:
        memory.has_recording_consent = payload.has_recording_consent
    if payload.voice_cloning_consent is not None:
        memory.voice_cloning_consent = payload.voice_cloning_consent

    db.commit()
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory)


@router.post("/{memory_id}/transcribe", response_model=MemoryResponse)
async def transcribe_saved_memory(
    memory_id: str,
    language_code: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    memory = _get_owned_memory(memory_id, family_id, db)
    if not memory.original_audio_path:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No original audio file is attached to this memory.",
        )

    audio_bytes = await download_audio_bytes(memory.original_audio_path)
    ext = "." + memory.original_audio_path.rsplit(".", 1)[-1].lower()
    mime_map = {
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
        ".m4a": "audio/mp4",
        ".ogg": "audio/ogg",
        ".webm": "audio/webm",
        ".flac": "audio/flac",
    }
    stt_result = await transcribe_audio(
        audio_bytes=audio_bytes,
        filename=f"memory{ext}",
        content_type=mime_map.get(ext, "audio/webm"),
        language_code=language_code or memory.language,
        db=db,
        user_id=current_user.id,
        family_id=family_id,
        memory_id=memory.id,
    )

    memory.transcript = stt_result["transcript"]
    _save_artifact(
        db,
        family_id=family_id,
        memory_id=memory.id,
        user_id=current_user.id,
        artifact_type="transcript",
        language_code=stt_result.get("language_code") or language_code or memory.language,
        content_text=memory.transcript,
        source_service="saaras",
        source_model=stt_result.get("model"),
    )
    db.commit()
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory)


@router.post("/{memory_id}/generate-story", response_model=MemoryResponse)
async def generate_story_for_memory(
    memory_id: str,
    payload: StoryGenerateRequest = StoryGenerateRequest(),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    memory = _get_owned_memory(memory_id, family_id, db)
    if not memory.transcript:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please add or transcribe a transcript before generating a story.",
        )

    target_lang = payload.language_code or memory.language
    result = await generate_family_story(
        transcript=memory.transcript,
        title=memory.title,
        member_name=memory.family_member.name if memory.family_member else None,
        language_code=target_lang,
        db=db,
        user_id=current_user.id,
        family_id=family_id,
        memory_id=memory.id,
    )
    memory.generated_story = result["content"]
    _save_artifact(
        db,
        family_id=family_id,
        memory_id=memory.id,
        user_id=current_user.id,
        artifact_type="story",
        language_code=target_lang,
        content_text=result["content"],
        source_service="sarvam_105b",
        source_model=result.get("model"),
    )
    db.commit()
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory)


@router.post("/{memory_id}/narrate", response_model=MemoryResponse)
async def narrate_saved_memory(
    memory_id: str,
    payload: NarrateRequest = NarrateRequest(),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    memory = _get_owned_memory(memory_id, family_id, db)
    text_source = (
        (memory.generated_story if payload.use_story else memory.transcript)
        or memory.generated_story
        or memory.transcript
        or memory.description
    )
    if not text_source:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No story or transcript is available to narrate.",
        )

    target_lang = payload.language_code or memory.language
    wav_bytes, wav_mime, speaker = await synthesize_narration(
        text=text_source,
        language_code=target_lang,
        speaker=payload.speaker,
        db=db,
        user_id=current_user.id,
        family_id=family_id,
        memory_id=memory.id,
    )

    if memory.narrated_audio_path:
        await delete_audio_file(memory.narrated_audio_path)

    narrated_path = build_storage_path(family_id, "narrated", ".wav")
    narrated_url = await upload_audio_bytes(narrated_path, wav_bytes, wav_mime)

    memory.narrated_audio_path = narrated_path
    memory.narrated_audio_url = narrated_url
    _save_artifact(
        db,
        family_id=family_id,
        memory_id=memory.id,
        user_id=current_user.id,
        artifact_type="narration",
        language_code=target_lang,
        storage_path=narrated_path,
        media_url=narrated_url,
        source_service="bulbul",
        source_model=get_settings().SARVAM_TTS_MODEL,
        metadata={"speaker": speaker, "source_text_type": "story" if payload.use_story and memory.generated_story else "transcript"},
    )
    db.commit()
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory, refresh_urls=False)


@router.post("/{memory_id}/translate", response_model=MemoryArtifactResponse)
async def translate_saved_memory(
    memory_id: str,
    payload: MemoryTranslateRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Translate a saved memory using Mayura / Sarvam Translate and save separately."""
    memory = _get_owned_memory(memory_id, family_id, db)
    text_source = (
        (memory.generated_story if payload.use_story else memory.transcript)
        or memory.generated_story
        or memory.transcript
        or memory.description
    )
    if not text_source:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No text is available on this memory to translate.",
        )

    model = payload.model if payload.model in {"mayura:v1", "sarvam-translate:v1"} else "mayura:v1"
    result = await sarvam_translate.translate_text(
        text_source[: 2000 if model == "sarvam-translate:v1" else 1000],
        source_language_code=payload.source_language_code or memory.language or "auto",
        target_language_code=payload.target_language_code,
        model=model,
        db=db,
        user_id=current_user.id,
        family_id=family_id,
        memory_id=memory.id,
    )
    translated_text = (
        result.get("translated_text") if isinstance(result, dict) else None
    ) or ""
    if not translated_text:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Translation service returned empty text.",
        )

    artifact = _save_artifact(
        db,
        family_id=family_id,
        memory_id=memory.id,
        user_id=current_user.id,
        artifact_type="translation",
        language_code=payload.target_language_code,
        content_text=translated_text,
        source_service="mayura_translate",
        source_model=model,
        metadata={"source_language_code": payload.source_language_code or memory.language},
    )
    db.commit()
    db.refresh(artifact)
    return MemoryArtifactResponse(
        id=artifact.id,
        memory_id=artifact.memory_id,
        artifact_type=artifact.artifact_type,
        language_code=artifact.language_code,
        content_text=artifact.content_text,
        metadata=_safe_parse_json_dict(artifact.metadata_json),
        media_url=None,
        source_service=artifact.source_service,
        source_model=artifact.source_model,
        created_at=artifact.created_at,
    )


@router.post("/{memory_id}/classify", response_model=MemoryResponse)
async def classify_saved_memory(
    memory_id: str,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Run Sarvam Prism classification, sensitivity check, and archival tagging."""
    memory = _get_owned_memory(memory_id, family_id, db)
    text_source = " ".join(
        p for p in [memory.title, memory.description, memory.transcript, memory.generated_story] if p
    ).strip()
    if len(text_source) < 5:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add a description or transcript before classifying this memory.",
        )

    result = await sarvam_prism.classify_family_memory(
        text_source,
        db=db,
        user_id=current_user.id,
        family_id=family_id,
        memory_id=memory.id,
    )

    decisions = result.get("answers") or result.get("decisions") or result if isinstance(result, dict) else {}
    category_val = None
    sensitivity_val = None
    tags: list[str] = []

    if isinstance(decisions, dict):
        cat_obj = decisions.get("category")
        if isinstance(cat_obj, dict):
            category_val = cat_obj.get("choice") or cat_obj.get("value") or cat_obj.get("answer")
        elif isinstance(cat_obj, str):
            category_val = cat_obj

        sens_obj = decisions.get("sensitivity")
        if isinstance(sens_obj, dict):
            sensitivity_val = sens_obj.get("choice") or sens_obj.get("value") or sens_obj.get("answer")
        elif isinstance(sens_obj, str):
            sensitivity_val = sens_obj

        if category_val:
            tags.append(str(category_val).lower())
        if decisions.get("has_audio_worthy_story") in (True, "yes") or (
            isinstance(decisions.get("has_audio_worthy_story"), dict)
            and decisions["has_audio_worthy_story"].get("answer") in (True, "yes")
        ):
            tags.append("audio-worthy")
        if decisions.get("contains_historical_detail") in (True, "yes") or (
            isinstance(decisions.get("contains_historical_detail"), dict)
            and decisions["contains_historical_detail"].get("answer") in (True, "yes")
        ):
            tags.append("historical-detail")

    if category_val:
        memory.ai_category = str(category_val)[:60]
    if sensitivity_val:
        memory.sensitivity_level = str(sensitivity_val)[:32]
        memory.requires_review = str(sensitivity_val).lower() == "review"
    if tags:
        memory.ai_tags = json.dumps(list(dict.fromkeys(tags)))

    _save_artifact(
        db,
        family_id=family_id,
        memory_id=memory.id,
        user_id=current_user.id,
        artifact_type="prism_classification",
        language_code=memory.language,
        content_text=json.dumps(tags),
        metadata=result if isinstance(result, dict) else {"raw": str(result)},
        source_service="sarvam_prism",
        source_model=get_settings().SARVAM_PRISM_MODEL,
    )
    db.commit()
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory)


@router.delete("/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_memory(
    memory_id: str,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    memory = _get_owned_memory(memory_id, family_id, db)
    orig_path = memory.original_audio_path
    narr_path = memory.narrated_audio_path

    db.delete(memory)
    db.commit()

    await delete_audio_file(orig_path)
    await delete_audio_file(narr_path)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
