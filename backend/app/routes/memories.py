from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.family import FamilyMember
from app.models.memory import Memory
from app.models.user import User
from app.schemas.memory import (
    MemoryResponse,
    MemoryUpdate,
    NarrateRequest,
    StoryGenerateRequest,
)
from app.services.sarvam_stt import transcribe_audio
from app.services.sarvam_tts import synthesize_narration
from app.services.story_generator import generate_family_story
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
            )
        )

    items = query.order_by(Memory.memory_date.desc(), Memory.created_at.desc()).all()
    return [await serialize_memory(m) for m in items]


@router.get("/{memory_id}", response_model=MemoryResponse)
async def get_memory_details(
    memory_id: str,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory)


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
    auto_transcribe: bool = Form(default=False),
    auto_story: bool = Form(default=False),
    auto_narrate: bool = Form(default=False),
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
            )
            final_transcript = stt_result["transcript"] or None

    if auto_story and final_transcript:
        story_result = await generate_family_story(
            transcript=final_transcript,
            title=title.strip(),
            member_name=member.name if member else None,
            language_code=language,
        )
        generated_story = story_result["content"]

    if auto_narrate and (generated_story or final_transcript):
        text_to_read = generated_story or final_transcript or ""
        wav_bytes, wav_mime, _ = await synthesize_narration(
            text=text_to_read,
            language_code=language,
        )
        narrated_audio_path = build_storage_path(family_id, "narrated", ".wav")
        narrated_audio_url = await upload_audio_bytes(narrated_audio_path, wav_bytes, wav_mime)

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
    )
    db.add(memory)
    db.commit()
    db.refresh(memory)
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

    db.commit()
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory)


@router.post("/{memory_id}/transcribe", response_model=MemoryResponse)
async def transcribe_saved_memory(
    memory_id: str,
    language_code: Optional[str] = Query(default=None),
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
    )

    memory.transcript = stt_result["transcript"]
    db.commit()
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory)


@router.post("/{memory_id}/generate-story", response_model=MemoryResponse)
async def generate_story_for_memory(
    memory_id: str,
    payload: StoryGenerateRequest = StoryGenerateRequest(),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    memory = _get_owned_memory(memory_id, family_id, db)
    if not memory.transcript:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please add or transcribe a transcript before generating a story.",
        )

    result = await generate_family_story(
        transcript=memory.transcript,
        title=memory.title,
        member_name=memory.family_member.name if memory.family_member else None,
        language_code=payload.language_code or memory.language,
    )
    memory.generated_story = result["content"]
    db.commit()
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory)


@router.post("/{memory_id}/narrate", response_model=MemoryResponse)
async def narrate_saved_memory(
    memory_id: str,
    payload: NarrateRequest = NarrateRequest(),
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

    wav_bytes, wav_mime, _ = await synthesize_narration(
        text=text_source,
        language_code=payload.language_code or memory.language,
        speaker=payload.speaker,
    )

    if memory.narrated_audio_path:
        await delete_audio_file(memory.narrated_audio_path)

    narrated_path = build_storage_path(family_id, "narrated", ".wav")
    narrated_url = await upload_audio_bytes(narrated_path, wav_bytes, wav_mime)

    memory.narrated_audio_path = narrated_path
    memory.narrated_audio_url = narrated_url
    db.commit()
    memory = _get_owned_memory(memory_id, family_id, db)
    return await serialize_memory(memory, refresh_urls=False)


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
