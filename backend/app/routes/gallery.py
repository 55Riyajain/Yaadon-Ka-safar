import hashlib
import json
from datetime import date
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import extract, func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.family import FamilyMember
from app.models.gallery import GalleryAlbum, GalleryItem
from app.models.memory import Memory
from app.models.user import User
from app.schemas.gallery import (
    GalleryAlbumCreate,
    GalleryAlbumResponse,
    GalleryItemResponse,
    GalleryItemUpdate,
    GallerySearchRequest,
    PhotoStoryGenerateRequest,
)
from app.services.story_generator import generate_photo_story, search_gallery_natural_language
from app.utils.dependencies import get_current_user, require_user_family
from app.utils.storage import (
    build_storage_path,
    delete_audio_file,
    get_audio_url,
    upload_audio_bytes,
    validate_media_upload,
)

router = APIRouter(prefix="/api/gallery", tags=["Family Heritage Gallery"])


def _safe_json_list(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x).strip() for x in parsed if str(x).strip()]
    except json.JSONDecodeError:
        pass
    return []


async def _serialize_item(item: GalleryItem, duplicate_hashes: set[str]) -> GalleryItemResponse:
    media_url = await get_audio_url(item.storage_path) if item.storage_path else None
    restored_url = (
        await get_audio_url(item.restored_storage_path) if item.restored_storage_path else None
    )
    return GalleryItemResponse(
        id=item.id,
        family_id=item.family_id,
        album_id=item.album_id,
        family_member_id=item.family_member_id,
        linked_memory_id=item.linked_memory_id,
        title=item.title,
        caption=item.caption,
        story=item.story,
        item_type="document" if item.item_type == "document" else "photo",
        generation=item.generation,
        life_chapter=item.life_chapter,
        event_name=item.event_name,
        location=item.location,
        photo_date=item.photo_date,
        year=item.year,
        people=_safe_json_list(item.people_json),
        media_url=media_url,
        restored_url=restored_url,
        mime_type=item.mime_type,
        file_size=item.file_size or 0,
        file_hash=item.file_hash,
        is_duplicate=bool(item.file_hash and item.file_hash in duplicate_hashes),
        extracted_text=item.extracted_text,
        translated_text=item.translated_text,
        translated_language=item.translated_language,
        voice_description=item.voice_description,
        is_favorite=bool(item.is_favorite),
        is_capsule=bool(item.is_capsule),
        unlock_date=item.unlock_date,
        dedicated_to=item.dedicated_to,
        capsule_message=item.capsule_message,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


def _find_duplicate_hashes(db: Session, family_id: str) -> set[str]:
    rows = (
        db.query(GalleryItem.file_hash, func.count(GalleryItem.id))
        .filter(GalleryItem.family_id == family_id, GalleryItem.file_hash.isnot(None))
        .group_by(GalleryItem.file_hash)
        .having(func.count(GalleryItem.id) > 1)
        .all()
    )
    return {r[0] for r in rows if r[0]}


def _get_owned_item(item_id: str, family_id: str, db: Session) -> GalleryItem:
    item = (
        db.query(GalleryItem)
        .filter(GalleryItem.id == item_id, GalleryItem.family_id == family_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gallery item not found.")
    return item


# ─── Albums ──────────────────────────────────────────────────────────────────

@router.get("/albums", response_model=List[GalleryAlbumResponse])
def list_albums(
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    counts: Dict[str, int] = dict(
        db.query(GalleryItem.album_id, func.count(GalleryItem.id))
        .filter(GalleryItem.family_id == family_id, GalleryItem.album_id.isnot(None))
        .group_by(GalleryItem.album_id)
        .all()
    )
    albums = (
        db.query(GalleryAlbum)
        .filter(GalleryAlbum.family_id == family_id)
        .order_by(GalleryAlbum.created_at.desc())
        .all()
    )
    result = []
    for album in albums:
        data = GalleryAlbumResponse.model_validate(album)
        data.item_count = counts.get(album.id, 0)
        result.append(data)
    return result


@router.post("/albums", response_model=GalleryAlbumResponse, status_code=status.HTTP_201_CREATED)
def create_album(
    payload: GalleryAlbumCreate,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    album = GalleryAlbum(
        family_id=family_id,
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
    )
    db.add(album)
    db.commit()
    db.refresh(album)
    data = GalleryAlbumResponse.model_validate(album)
    data.item_count = 0
    return data


@router.delete("/albums/{album_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_album(
    album_id: str,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    album = (
        db.query(GalleryAlbum)
        .filter(GalleryAlbum.id == album_id, GalleryAlbum.family_id == family_id)
        .first()
    )
    if not album:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Album not found.")
    db.delete(album)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ─── On This Day ─────────────────────────────────────────────────────────────

@router.get("/on-this-day", response_model=List[GalleryItemResponse])
async def get_gallery_on_this_day(
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    today = date.today()
    dup_hashes = _find_duplicate_hashes(db, family_id)
    rows = (
        db.query(GalleryItem)
        .filter(
            GalleryItem.family_id == family_id,
            GalleryItem.photo_date.isnot(None),
            extract("month", GalleryItem.photo_date) == today.month,
            extract("day", GalleryItem.photo_date) == today.day,
            extract("year", GalleryItem.photo_date) < today.year,
        )
        .order_by(GalleryItem.photo_date.desc())
        .all()
    )
    return [await _serialize_item(item, dup_hashes) for item in rows]


# ─── Items CRUD & Real Uploads ───────────────────────────────────────────────

@router.get("", response_model=List[GalleryItemResponse])
async def list_gallery_items(
    generation: Optional[str] = Query(default=None),
    album_id: Optional[str] = Query(default=None),
    item_type: Optional[str] = Query(default=None),
    life_chapter: Optional[str] = Query(default=None),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    query = db.query(GalleryItem).filter(GalleryItem.family_id == family_id)
    if generation:
        query = query.filter(GalleryItem.generation == generation)
    if album_id:
        query = query.filter(GalleryItem.album_id == album_id)
    if item_type in ("photo", "document"):
        query = query.filter(GalleryItem.item_type == item_type)
    if life_chapter:
        query = query.filter(GalleryItem.life_chapter == life_chapter)

    rows = query.order_by(GalleryItem.year.desc().nullslast(), GalleryItem.created_at.desc()).all()
    dup_hashes = _find_duplicate_hashes(db, family_id)
    return [await _serialize_item(item, dup_hashes) for item in rows]


@router.post("", response_model=GalleryItemResponse, status_code=status.HTTP_201_CREATED)
async def upload_gallery_item(
    file: UploadFile = File(...),
    title: str = Form(..., min_length=2, max_length=180),
    caption: str = Form(default=""),
    story: str = Form(default=""),
    item_type: str = Form(default="photo"),
    generation: str = Form(default=""),
    life_chapter: str = Form(default=""),
    event_name: str = Form(default=""),
    location: str = Form(default=""),
    photo_date: str = Form(default=""),
    year: Optional[int] = Form(default=None),
    album_id: str = Form(default=""),
    family_member_id: str = Form(default=""),
    linked_memory_id: str = Form(default=""),
    people_json: str = Form(default="[]"),
    extracted_text: str = Form(default=""),
    voice_description: str = Form(default=""),
    is_capsule: bool = Form(default=False),
    unlock_date: str = Form(default=""),
    dedicated_to: str = Form(default=""),
    capsule_message: str = Form(default=""),
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    data, ext, mime_type = await validate_media_upload(file)
    file_hash = hashlib.sha256(data).hexdigest()
    storage_path = build_storage_path(family_id, "gallery", ext)
    await upload_audio_bytes(storage_path, data, mime_type)

    parsed_photo_date: Optional[date] = None
    if photo_date.strip():
        try:
            parsed_photo_date = date.fromisoformat(photo_date.strip())
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="photo_date must use YYYY-MM-DD format.",
            )

    parsed_unlock_date: Optional[date] = None
    if unlock_date.strip():
        try:
            parsed_unlock_date = date.fromisoformat(unlock_date.strip())
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="unlock_date must use YYYY-MM-DD format.",
            )

    safe_album_id: Optional[str] = None
    if album_id.strip():
        album = (
            db.query(GalleryAlbum)
            .filter(GalleryAlbum.id == album_id.strip(), GalleryAlbum.family_id == family_id)
            .first()
        )
        if not album:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Album not found.")
        safe_album_id = album.id

    safe_member_id: Optional[str] = None
    if family_member_id.strip():
        member = (
            db.query(FamilyMember)
            .filter(
                FamilyMember.id == family_member_id.strip(),
                FamilyMember.family_id == family_id,
            )
            .first()
        )
        if not member:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Family member not found in your family space.",
            )
        safe_member_id = member.id

    safe_memory_id: Optional[str] = None
    if linked_memory_id.strip():
        memory = (
            db.query(Memory)
            .filter(Memory.id == linked_memory_id.strip(), Memory.family_id == family_id)
            .first()
        )
        if not memory:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Linked memory not found in your family space.",
            )
        safe_memory_id = memory.id

    clean_people = _safe_json_list(people_json)
    final_year = year or (parsed_photo_date.year if parsed_photo_date else None)
    safe_type = "document" if (item_type == "document" or ext == ".pdf") else "photo"

    item = GalleryItem(
        family_id=family_id,
        uploaded_by_user_id=current_user.id,
        album_id=safe_album_id,
        family_member_id=safe_member_id,
        linked_memory_id=safe_memory_id,
        title=title.strip(),
        caption=caption.strip() or None,
        story=story.strip() or None,
        item_type=safe_type,
        generation=generation.strip() or None,
        life_chapter=life_chapter.strip() or None,
        event_name=event_name.strip() or None,
        location=location.strip() or None,
        photo_date=parsed_photo_date,
        year=final_year,
        people_json=json.dumps(clean_people),
        storage_path=storage_path,
        mime_type=mime_type,
        file_size=len(data),
        file_hash=file_hash,
        extracted_text=extracted_text.strip() or None,
        voice_description=voice_description.strip() or None,
        is_capsule=is_capsule,
        unlock_date=parsed_unlock_date,
        dedicated_to=dedicated_to.strip() or None,
        capsule_message=capsule_message.strip() or None,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    dup_hashes = _find_duplicate_hashes(db, family_id)
    return await _serialize_item(item, dup_hashes)


@router.put("/{item_id}", response_model=GalleryItemResponse)
async def update_gallery_item(
    item_id: str,
    payload: GalleryItemUpdate,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    item = _get_owned_item(item_id, family_id, db)

    if payload.title is not None:
        item.title = payload.title.strip()
    if payload.caption is not None:
        item.caption = payload.caption.strip() or None
    if payload.story is not None:
        item.story = payload.story.strip() or None
    if payload.album_id is not None:
        if payload.album_id.strip():
            album = (
                db.query(GalleryAlbum)
                .filter(GalleryAlbum.id == payload.album_id.strip(), GalleryAlbum.family_id == family_id)
                .first()
            )
            if not album:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Album not found.")
            item.album_id = album.id
        else:
            item.album_id = None
    if payload.family_member_id is not None:
        if payload.family_member_id.strip():
            member = (
                db.query(FamilyMember)
                .filter(
                    FamilyMember.id == payload.family_member_id.strip(),
                    FamilyMember.family_id == family_id,
                )
                .first()
            )
            if not member:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Family member not found in your family space.",
                )
            item.family_member_id = member.id
        else:
            item.family_member_id = None
    if payload.linked_memory_id is not None:
        if payload.linked_memory_id.strip():
            memory = (
                db.query(Memory)
                .filter(Memory.id == payload.linked_memory_id.strip(), Memory.family_id == family_id)
                .first()
            )
            if not memory:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Linked memory not found in your family space.",
                )
            item.linked_memory_id = memory.id
        else:
            item.linked_memory_id = None
    if payload.generation is not None:
        item.generation = payload.generation.strip() or None
    if payload.life_chapter is not None:
        item.life_chapter = payload.life_chapter.strip() or None
    if payload.event_name is not None:
        item.event_name = payload.event_name.strip() or None
    if payload.location is not None:
        item.location = payload.location.strip() or None
    if payload.photo_date is not None:
        item.photo_date = payload.photo_date
        if payload.year is None:
            item.year = payload.photo_date.year
    if payload.year is not None:
        item.year = payload.year
    if payload.people is not None:
        item.people_json = json.dumps([p.strip() for p in payload.people if p.strip()])
    if payload.extracted_text is not None:
        item.extracted_text = payload.extracted_text.strip() or None
    if payload.translated_text is not None:
        item.translated_text = payload.translated_text.strip() or None
    if payload.translated_language is not None:
        item.translated_language = payload.translated_language.strip() or None
    if payload.voice_description is not None:
        item.voice_description = payload.voice_description.strip() or None
    if payload.is_favorite is not None:
        item.is_favorite = payload.is_favorite
    if payload.is_capsule is not None:
        item.is_capsule = payload.is_capsule
    if payload.unlock_date is not None:
        item.unlock_date = payload.unlock_date
    if payload.dedicated_to is not None:
        item.dedicated_to = payload.dedicated_to.strip() or None
    if payload.capsule_message is not None:
        item.capsule_message = payload.capsule_message.strip() or None

    db.commit()
    db.refresh(item)
    dup_hashes = _find_duplicate_hashes(db, family_id)
    return await _serialize_item(item, dup_hashes)


@router.post("/{item_id}/restored", response_model=GalleryItemResponse)
async def upload_restored_image(
    item_id: str,
    file: UploadFile = File(...),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Persist a restored copy of an old photograph alongside the original for before/after comparison."""
    item = _get_owned_item(item_id, family_id, db)
    data, ext, mime_type = await validate_media_upload(file)
    if ext == ".pdf":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Restored image must be JPG, PNG, or WebP.",
        )
    old_path = item.restored_storage_path
    new_path = build_storage_path(family_id, "derived", ext)
    await upload_audio_bytes(new_path, data, mime_type)
    item.restored_storage_path = new_path
    db.commit()
    db.refresh(item)
    if old_path:
        await delete_audio_file(old_path)
    dup_hashes = _find_duplicate_hashes(db, family_id)
    return await _serialize_item(item, dup_hashes)


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_gallery_item(
    item_id: str,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    item = _get_owned_item(item_id, family_id, db)
    orig_path = item.storage_path
    rest_path = item.restored_storage_path
    db.delete(item)
    db.commit()
    await delete_audio_file(orig_path)
    await delete_audio_file(rest_path)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ─── AI Photo Story Generator & Natural-Language Search (Sarvam 105B) ───────

@router.post("/story/generate")
async def generate_gallery_photo_story(
    payload: PhotoStoryGenerateRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    return await generate_photo_story(
        title=payload.title or "",
        notes=payload.notes or "",
        people=payload.people,
        event_name=payload.event_name or "",
        location=payload.location or "",
        photo_date=payload.photo_date or "",
        generation=payload.generation or "",
        extracted_text=payload.extracted_text or "",
        language_code=payload.language_code,
        db=db,
        user_id=current_user.id,
        family_id=family_id,
    )


@router.post("/search")
async def ai_search_gallery(
    payload: GallerySearchRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    db_items = (
        db.query(GalleryItem)
        .filter(GalleryItem.family_id == family_id)
        .order_by(GalleryItem.created_at.desc())
        .limit(80)
        .all()
    )
    catalog: List[dict] = []
    if db_items:
        for item in db_items:
            catalog.append({
                "id": item.id,
                "title": item.title,
                "people": ", ".join(_safe_json_list(item.people_json)),
                "event": item.event_name or "",
                "date": item.photo_date.isoformat() if item.photo_date else str(item.year or ""),
                "location": item.location or "",
                "generation": item.generation or "",
                "type": item.item_type,
                "text": " ".join(
                    filter(None, [item.caption, item.story, item.voice_description, item.extracted_text])
                ),
            })
    elif payload.items:
        catalog = payload.items[:60]

    return await search_gallery_natural_language(
        query=payload.query,
        catalog=catalog,
        db=db,
        user_id=current_user.id,
        family_id=family_id,
    )


@router.post("/{item_id}/convert-to-memory")
def convert_gallery_item_to_memory(
    item_id: str,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    item = _get_owned_item(item_id, family_id, db)
    content = (
        item.story
        or item.extracted_text
        or item.voice_description
        or item.caption
        or ""
    ).strip()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add a story, voice note, or extracted document text before converting to a memory.",
        )

    memory = Memory(
        family_id=family_id,
        family_member_id=item.family_member_id,
        recorded_by_user_id=current_user.id,
        title=item.title,
        description=(item.caption or content)[:500],
        language="hi-IN" if any("\u0900" <= ch <= "\u097f" for ch in content) else "en-IN",
        category="Letters" if item.item_type == "document" else (item.life_chapter or "Family"),
        location=item.location,
        memory_date=item.photo_date or (date(item.year, 1, 1) if item.year else date.today()),
        transcript=item.voice_description or item.extracted_text,
        generated_story=item.story or content,
    )
    db.add(memory)
    db.flush()
    item.linked_memory_id = memory.id
    db.commit()
    return {"memory_id": memory.id, "title": memory.title}
