import hashlib
import json
from datetime import date
from typing import Dict, List, Optional, Set

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.family import FamilyMember
from app.models.memory import Memory
from app.models.photos import (
    AlbumPhoto,
    FamilyPhoto,
    PhotoAlbum,
    PhotoFamilyMember,
    PhotoStory,
)
from app.models.user import User
from app.schemas.photos import (
    AlbumAddPhotosRequest,
    AlbumCreateRequest,
    AlbumResponse,
    AlbumUpdateRequest,
    PhotoAlbumSummary,
    PhotoFavoriteRequest,
    PhotoMemberTag,
    PhotoResponse,
    PhotoStoryCreate,
    PhotoStoryResponse,
    PhotoUpdateRequest,
    PhotoUploadBatchResponse,
)
from app.utils.config import get_settings
from app.utils.dependencies import get_current_user, require_user_family
from app.utils.storage import (
    build_storage_path,
    delete_audio_file,
    get_audio_url,
    upload_audio_bytes,
    validate_media_upload,
)

photos_router = APIRouter(prefix="/api/photos", tags=["Family Photo Gallery"])
albums_router = APIRouter(prefix="/api/albums", tags=["Family Photo Albums"])


def _safe_str_list(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            seen: Set[str] = set()
            result: List[str] = []
            for item in parsed:
                clean = str(item).strip()
                if clean and clean.lower() not in seen:
                    seen.add(clean.lower())
                    result.append(clean)
            return result
    except json.JSONDecodeError:
        # Allow comma-separated fallback for form fields
        return [part.strip() for part in raw.split(",") if part.strip()]
    return []


def _parse_iso_date(raw: Optional[str], field_name: str) -> Optional[date]:
    if not raw or not raw.strip():
        return None
    try:
        return date.fromisoformat(raw.strip())
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{field_name} must use YYYY-MM-DD format.",
        )


def _derive_city(location: Optional[str], explicit_city: Optional[str]) -> Optional[str]:
    if explicit_city and explicit_city.strip():
        return explicit_city.strip()
    if location and location.strip():
        return location.split(",")[0].strip() or None
    return None


def _duplicate_hashes(db: Session, workspace_id: str) -> Set[str]:
    rows = (
        db.query(FamilyPhoto.file_hash, func.count(FamilyPhoto.id))
        .filter(FamilyPhoto.workspace_id == workspace_id, FamilyPhoto.file_hash.isnot(None))
        .group_by(FamilyPhoto.file_hash)
        .having(func.count(FamilyPhoto.id) > 1)
        .all()
    )
    return {row[0] for row in rows if row[0]}


def _owned_photo(photo_id: str, workspace_id: str, db: Session) -> FamilyPhoto:
    photo = (
        db.query(FamilyPhoto)
        .filter(FamilyPhoto.id == photo_id, FamilyPhoto.workspace_id == workspace_id)
        .first()
    )
    if not photo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photograph not found.")
    return photo


def _owned_album(album_id: str, workspace_id: str, db: Session) -> PhotoAlbum:
    album = (
        db.query(PhotoAlbum)
        .filter(PhotoAlbum.id == album_id, PhotoAlbum.workspace_id == workspace_id)
        .first()
    )
    if not album:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Album not found.")
    return album


def _validate_member_ids(db: Session, workspace_id: str, member_ids: List[str]) -> List[FamilyMember]:
    clean_ids = [mid.strip() for mid in member_ids if str(mid).strip()]
    if not clean_ids:
        return []
    found = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == workspace_id, FamilyMember.id.in_(clean_ids))
        .all()
    )
    if len(found) != len(set(clean_ids)):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more selected family members were not found in this family space.",
        )
    return found


def _validate_album_ids(db: Session, workspace_id: str, album_ids: List[str]) -> List[PhotoAlbum]:
    clean_ids = [aid.strip() for aid in album_ids if str(aid).strip()]
    if not clean_ids:
        return []
    found = (
        db.query(PhotoAlbum)
        .filter(PhotoAlbum.workspace_id == workspace_id, PhotoAlbum.id.in_(clean_ids))
        .all()
    )
    if len(found) != len(set(clean_ids)):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more selected albums were not found in this family space.",
        )
    return found


def _validate_memory_id(db: Session, workspace_id: str, memory_id: Optional[str]) -> Optional[Memory]:
    if not memory_id or not memory_id.strip():
        return None
    memory = (
        db.query(Memory)
        .filter(Memory.id == memory_id.strip(), Memory.family_id == workspace_id)
        .first()
    )
    if not memory:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Linked family memory was not found in this family space.",
        )
    return memory


def _sync_photo_members(
    db: Session,
    photo: FamilyPhoto,
    members: List[FamilyMember],
    user_id: str,
) -> None:
    db.query(PhotoFamilyMember).filter(
        PhotoFamilyMember.photo_id == photo.id,
        PhotoFamilyMember.workspace_id == photo.workspace_id,
    ).delete(synchronize_session=False)
    for member in members:
        db.add(
            PhotoFamilyMember(
                workspace_id=photo.workspace_id,
                user_id=user_id,
                photo_id=photo.id,
                family_member_id=member.id,
            )
        )


def _sync_photo_albums(
    db: Session,
    photo: FamilyPhoto,
    albums: List[PhotoAlbum],
    user_id: str,
) -> None:
    db.query(AlbumPhoto).filter(
        AlbumPhoto.photo_id == photo.id,
        AlbumPhoto.workspace_id == photo.workspace_id,
    ).delete(synchronize_session=False)
    for album in albums:
        db.add(
            AlbumPhoto(
                workspace_id=photo.workspace_id,
                user_id=user_id,
                album_id=album.id,
                photo_id=photo.id,
            )
        )


async def _serialize_photo(
    photo: FamilyPhoto,
    db: Session,
    dup_hashes: Set[str],
    member_map: Optional[Dict[str, FamilyMember]] = None,
    album_map: Optional[Dict[str, PhotoAlbum]] = None,
    memory_title_map: Optional[Dict[str, str]] = None,
) -> PhotoResponse:
    media_url = await get_audio_url(photo.storage_path)
    restored_url = (
        await get_audio_url(photo.restored_storage_path) if photo.restored_storage_path else None
    )

    if member_map is None:
        m_ids = [link.family_member_id for link in photo.member_links]
        rows = (
            db.query(FamilyMember)
            .filter(FamilyMember.family_id == photo.workspace_id, FamilyMember.id.in_(m_ids))
            .all()
            if m_ids
            else []
        )
        member_map = {m.id: m for m in rows}

    if album_map is None:
        a_ids = [link.album_id for link in photo.album_links]
        rows = (
            db.query(PhotoAlbum)
            .filter(PhotoAlbum.workspace_id == photo.workspace_id, PhotoAlbum.id.in_(a_ids))
            .all()
            if a_ids
            else []
        )
        album_map = {a.id: a for a in rows}

    if memory_title_map is None:
        mem_ids = [s.memory_id for s in photo.stories if s.memory_id]
        rows = (
            db.query(Memory.id, Memory.title)
            .filter(Memory.family_id == photo.workspace_id, Memory.id.in_(mem_ids))
            .all()
            if mem_ids
            else []
        )
        memory_title_map = {row[0]: row[1] for row in rows}

    member_tags: List[PhotoMemberTag] = []
    people_names = _safe_str_list(photo.people_names_json)
    people_lower = {p.lower() for p in people_names}

    for link in photo.member_links:
        member = member_map.get(link.family_member_id)
        if member:
            member_tags.append(
                PhotoMemberTag(
                    family_member_id=member.id,
                    name=member.name,
                    relation=member.relation,
                )
            )
            if member.name.lower() not in people_lower:
                people_names.append(member.name)
                people_lower.add(member.name.lower())

    album_summaries = [
        PhotoAlbumSummary(id=album_map[link.album_id].id, name=album_map[link.album_id].name, category=album_map[link.album_id].category)
        for link in photo.album_links
        if link.album_id in album_map
    ]

    story_responses = [
        PhotoStoryResponse(
            id=s.id,
            photo_id=s.photo_id,
            workspace_id=s.workspace_id,
            user_id=s.user_id,
            memory_id=s.memory_id,
            memory_title=memory_title_map.get(s.memory_id) if s.memory_id else None,
            title=s.title,
            story_text=s.story_text,
            language=s.language,
            translated_text=s.translated_text,
            translated_language=s.translated_language,
            source=s.source,
            created_at=s.created_at,
            updated_at=s.updated_at,
        )
        for s in photo.stories
    ]

    linked_story = next((s for s in photo.stories if s.memory_id), None)
    primary_story = photo.stories[0].story_text if photo.stories else None

    return PhotoResponse(
        id=photo.id,
        workspace_id=photo.workspace_id,
        user_id=photo.user_id,
        title=photo.title,
        description=photo.description,
        caption=photo.caption,
        item_type="document" if photo.item_type == "document" else "photo",
        category=photo.category,
        generation=photo.generation,
        life_chapter=photo.life_chapter,
        event_name=photo.event_name,
        event_date=photo.event_date,
        year=photo.year,
        location=photo.location,
        city=photo.city,
        tags=_safe_str_list(photo.tags_json),
        people=people_names,
        family_members=member_tags,
        albums=album_summaries,
        stories=story_responses,
        primary_story=primary_story,
        linked_memory_id=linked_story.memory_id if linked_story else None,
        linked_memory_title=memory_title_map.get(linked_story.memory_id) if linked_story and linked_story.memory_id else None,
        storage_bucket=photo.storage_bucket,
        storage_path=photo.storage_path,
        media_url=media_url,
        restored_url=restored_url,
        original_filename=photo.original_filename,
        mime_type=photo.mime_type,
        file_size=photo.file_size or 0,
        file_hash=photo.file_hash,
        is_duplicate=bool(photo.file_hash and photo.file_hash in dup_hashes),
        extracted_text=photo.extracted_text,
        translated_text=photo.translated_text,
        translated_language=photo.translated_language,
        voice_description=photo.voice_description,
        is_favorite=bool(photo.is_favorite),
        is_capsule=bool(photo.is_capsule),
        unlock_date=photo.unlock_date,
        dedicated_to=photo.dedicated_to,
        capsule_message=photo.capsule_message,
        created_at=photo.created_at,
        updated_at=photo.updated_at,
    )


# ─── Photos Endpoints (/api/photos) ──────────────────────────────────────────

@photos_router.post(
    "/upload",
    response_model=PhotoUploadBatchResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_photos(
    files: List[UploadFile] = File(...),
    title: str = Form(default=""),
    description: str = Form(default=""),
    caption: str = Form(default=""),
    story_text: str = Form(default=""),
    item_type: str = Form(default="photo"),
    category: str = Form(default=""),
    generation: str = Form(default=""),
    life_chapter: str = Form(default=""),
    event_name: str = Form(default=""),
    event_date: str = Form(default=""),
    year: Optional[int] = Form(default=None),
    location: str = Form(default=""),
    city: str = Form(default=""),
    tags_json: str = Form(default="[]"),
    people_names_json: str = Form(default="[]"),
    family_member_ids_json: str = Form(default="[]"),
    album_ids_json: str = Form(default="[]"),
    linked_memory_id: str = Form(default=""),
    extracted_text: str = Form(default=""),
    translated_text: str = Form(default=""),
    translated_language: str = Form(default=""),
    voice_description: str = Form(default=""),
    is_capsule: bool = Form(default=False),
    unlock_date: str = Form(default=""),
    dedicated_to: str = Form(default=""),
    capsule_message: str = Form(default=""),
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Upload one or multiple family photographs/documents to Supabase Storage and PostgreSQL."""
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please attach at least one image or PDF file.",
        )
    if len(files) > 20:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You can upload up to 20 files at once.",
        )

    settings = get_settings()
    parsed_event_date = _parse_iso_date(event_date, "event_date")
    parsed_unlock_date = _parse_iso_date(unlock_date, "unlock_date")
    final_year = year or (parsed_event_date.year if parsed_event_date else None)
    if final_year is not None and not (1850 <= final_year <= 2100):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="year must be between 1850 and 2100.",
        )

    tags = _safe_str_list(tags_json)
    people_names = _safe_str_list(people_names_json)
    member_ids = _safe_str_list(family_member_ids_json)
    album_ids = _safe_str_list(album_ids_json)

    validated_members = _validate_member_ids(db, workspace_id, member_ids)
    validated_albums = _validate_album_ids(db, workspace_id, album_ids)
    validated_memory = _validate_memory_id(db, workspace_id, linked_memory_id)

    # Merge manually tagged member names into people list (no automatic face recognition)
    people_lower = {p.lower() for p in people_names}
    for member in validated_members:
        if member.name.lower() not in people_lower:
            people_names.append(member.name)
            people_lower.add(member.name.lower())

    derived_city = _derive_city(location, city)
    created_photos: List[FamilyPhoto] = []

    for index, upload in enumerate(files):
        data, ext, mime_type = await validate_media_upload(upload)
        file_hash = hashlib.sha256(data).hexdigest()
        storage_path = build_storage_path(workspace_id, "gallery", ext)
        await upload_audio_bytes(storage_path, data, mime_type)

        base_name = (upload.filename or f"Family Memory {index + 1}").rsplit(".", 1)[0]
        clean_base = base_name.replace("-", " ").replace("_", " ").strip() or f"Family Memory {index + 1}"
        if title.strip():
            photo_title = title.strip() if len(files) == 1 else f"{title.strip()} ({index + 1})"
        else:
            photo_title = clean_base[:180]

        safe_type = "document" if (item_type == "document" or ext == ".pdf") else "photo"

        photo = FamilyPhoto(
            workspace_id=workspace_id,
            user_id=current_user.id,
            title=photo_title,
            description=description.strip() or None,
            caption=caption.strip() or None,
            item_type=safe_type,
            category=category.strip() or None,
            generation=generation.strip() or None,
            life_chapter=life_chapter.strip() or None,
            event_name=event_name.strip() or None,
            event_date=parsed_event_date,
            year=final_year,
            location=location.strip() or None,
            city=derived_city,
            tags_json=json.dumps(tags),
            people_names_json=json.dumps(people_names),
            storage_bucket=settings.SUPABASE_STORAGE_BUCKET,
            storage_path=storage_path,
            original_filename=(upload.filename or "")[:255] or None,
            mime_type=mime_type,
            file_size=len(data),
            file_hash=file_hash,
            extracted_text=extracted_text.strip() or None,
            translated_text=translated_text.strip() or None,
            translated_language=translated_language.strip() or None,
            voice_description=voice_description.strip() or None,
            is_capsule=is_capsule,
            unlock_date=parsed_unlock_date if is_capsule else None,
            dedicated_to=dedicated_to.strip() if is_capsule else None,
            capsule_message=capsule_message.strip() if is_capsule else None,
        )
        db.add(photo)
        db.flush()

        for member in validated_members:
            db.add(
                PhotoFamilyMember(
                    workspace_id=workspace_id,
                    user_id=current_user.id,
                    photo_id=photo.id,
                    family_member_id=member.id,
                )
            )
        for album in validated_albums:
            db.add(
                AlbumPhoto(
                    workspace_id=workspace_id,
                    user_id=current_user.id,
                    album_id=album.id,
                    photo_id=photo.id,
                )
            )
            if not album.cover_photo_id and safe_type == "photo":
                album.cover_photo_id = photo.id

        if story_text.strip() or validated_memory:
            db.add(
                PhotoStory(
                    workspace_id=workspace_id,
                    user_id=current_user.id,
                    photo_id=photo.id,
                    memory_id=validated_memory.id if validated_memory else None,
                    title=photo_title,
                    story_text=story_text.strip()
                    or (validated_memory.generated_story or validated_memory.transcript or validated_memory.title),
                    language=translated_language.strip() or "en-IN",
                    source="linked_memory" if (validated_memory and not story_text.strip()) else "manual",
                )
            )

        created_photos.append(photo)

    db.commit()
    for p in created_photos:
        db.refresh(p)

    dup_hashes = _duplicate_hashes(db, workspace_id)
    serialized = [await _serialize_photo(p, db, dup_hashes) for p in created_photos]
    return PhotoUploadBatchResponse(uploaded=serialized, count=len(serialized))


@photos_router.get("", response_model=List[PhotoResponse])
async def list_photos(
    search: Optional[str] = Query(default=None, max_length=200),
    person: Optional[str] = Query(default=None, max_length=120),
    year: Optional[int] = Query(default=None, ge=1850, le=2100),
    city: Optional[str] = Query(default=None, max_length=120),
    album_id: Optional[str] = Query(default=None, max_length=36),
    category: Optional[str] = Query(default=None, max_length=80),
    generation: Optional[str] = Query(default=None, max_length=60),
    item_type: Optional[str] = Query(default=None, max_length=24),
    favorite: Optional[bool] = Query(default=None),
    sort: str = Query(default="newest", pattern="^(newest|oldest|favorites)$"),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    query = db.query(FamilyPhoto).filter(FamilyPhoto.workspace_id == workspace_id)

    if year is not None:
        query = query.filter(FamilyPhoto.year == year)
    if city and city.strip():
        city_term = f"%{city.strip()}%"
        query = query.filter(or_(FamilyPhoto.city.ilike(city_term), FamilyPhoto.location.ilike(city_term)))
    if category and category.strip():
        query = query.filter(FamilyPhoto.category.ilike(category.strip()))
    if generation and generation.strip():
        query = query.filter(FamilyPhoto.generation == generation.strip())
    if item_type in ("photo", "document"):
        query = query.filter(FamilyPhoto.item_type == item_type)
    if favorite is True:
        query = query.filter(FamilyPhoto.is_favorite.is_(True))

    if album_id and album_id.strip():
        query = query.join(AlbumPhoto, AlbumPhoto.photo_id == FamilyPhoto.id).filter(
            AlbumPhoto.album_id == album_id.strip(),
            AlbumPhoto.workspace_id == workspace_id,
        )

    if person and person.strip():
        term = person.strip()
        like_term = f"%{term}%"
        matched_ids = [
            row[0]
            for row in db.query(PhotoFamilyMember.photo_id)
            .join(FamilyMember, FamilyMember.id == PhotoFamilyMember.family_member_id)
            .filter(
                PhotoFamilyMember.workspace_id == workspace_id,
                or_(
                    PhotoFamilyMember.family_member_id == term,
                    FamilyMember.name.ilike(like_term),
                ),
            )
            .all()
        ]
        if matched_ids:
            query = query.filter(
                or_(FamilyPhoto.id.in_(matched_ids), FamilyPhoto.people_names_json.ilike(like_term))
            )
        else:
            query = query.filter(FamilyPhoto.people_names_json.ilike(like_term))

    if search and search.strip():
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                FamilyPhoto.title.ilike(q),
                FamilyPhoto.description.ilike(q),
                FamilyPhoto.caption.ilike(q),
                FamilyPhoto.location.ilike(q),
                FamilyPhoto.city.ilike(q),
                FamilyPhoto.event_name.ilike(q),
                FamilyPhoto.category.ilike(q),
                FamilyPhoto.tags_json.ilike(q),
                FamilyPhoto.people_names_json.ilike(q),
                FamilyPhoto.extracted_text.ilike(q),
                FamilyPhoto.voice_description.ilike(q),
            )
        )

    if sort == "oldest":
        query = query.order_by(FamilyPhoto.event_date.asc().nullslast(), FamilyPhoto.year.asc().nullslast(), FamilyPhoto.created_at.asc())
    elif sort == "favorites":
        query = query.order_by(FamilyPhoto.is_favorite.desc(), FamilyPhoto.created_at.desc())
    else:
        query = query.order_by(FamilyPhoto.event_date.desc().nullslast(), FamilyPhoto.year.desc().nullslast(), FamilyPhoto.created_at.desc())

    rows = query.distinct().all()
    dup_hashes = _duplicate_hashes(db, workspace_id)

    all_members = db.query(FamilyMember).filter(FamilyMember.family_id == workspace_id).all()
    all_albums = db.query(PhotoAlbum).filter(PhotoAlbum.workspace_id == workspace_id).all()
    all_memories = db.query(Memory.id, Memory.title).filter(Memory.family_id == workspace_id).all()

    member_map = {m.id: m for m in all_members}
    album_map = {a.id: a for a in all_albums}
    memory_title_map = {m[0]: m[1] for m in all_memories}

    return [
        await _serialize_photo(photo, db, dup_hashes, member_map, album_map, memory_title_map)
        for photo in rows
    ]


@photos_router.get("/{photo_id}", response_model=PhotoResponse)
async def get_photo(
    photo_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    photo = _owned_photo(photo_id, workspace_id, db)
    dup_hashes = _duplicate_hashes(db, workspace_id)
    return await _serialize_photo(photo, db, dup_hashes)


@photos_router.put("/{photo_id}", response_model=PhotoResponse)
async def update_photo(
    photo_id: str,
    payload: PhotoUpdateRequest,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    photo = _owned_photo(photo_id, workspace_id, db)

    if payload.title is not None:
        photo.title = payload.title.strip()
    if payload.description is not None:
        photo.description = payload.description.strip() or None
    if payload.caption is not None:
        photo.caption = payload.caption.strip() or None
    if payload.category is not None:
        photo.category = payload.category.strip() or None
    if payload.generation is not None:
        photo.generation = payload.generation.strip() or None
    if payload.life_chapter is not None:
        photo.life_chapter = payload.life_chapter.strip() or None
    if payload.event_name is not None:
        photo.event_name = payload.event_name.strip() or None
    if payload.event_date is not None:
        photo.event_date = payload.event_date
        if payload.year is None:
            photo.year = payload.event_date.year
    if payload.year is not None:
        photo.year = payload.year
    if payload.location is not None:
        photo.location = payload.location.strip() or None
        if payload.city is None:
            photo.city = _derive_city(photo.location, None)
    if payload.city is not None:
        photo.city = payload.city.strip() or None
    if payload.tags is not None:
        photo.tags_json = json.dumps([t.strip() for t in payload.tags if t.strip()])
    if payload.people_names is not None:
        photo.people_names_json = json.dumps([p.strip() for p in payload.people_names if p.strip()])
    if payload.extracted_text is not None:
        photo.extracted_text = payload.extracted_text.strip() or None
    if payload.translated_text is not None:
        photo.translated_text = payload.translated_text.strip() or None
    if payload.translated_language is not None:
        photo.translated_language = payload.translated_language.strip() or None
    if payload.voice_description is not None:
        photo.voice_description = payload.voice_description.strip() or None
    if payload.is_favorite is not None:
        photo.is_favorite = payload.is_favorite
    if payload.is_capsule is not None:
        photo.is_capsule = payload.is_capsule
    if payload.unlock_date is not None:
        photo.unlock_date = payload.unlock_date
    if payload.dedicated_to is not None:
        photo.dedicated_to = payload.dedicated_to.strip() or None
    if payload.capsule_message is not None:
        photo.capsule_message = payload.capsule_message.strip() or None

    if payload.family_member_ids is not None:
        members = _validate_member_ids(db, workspace_id, payload.family_member_ids)
        _sync_photo_members(db, photo, members, current_user.id)

    if payload.album_ids is not None:
        albums = _validate_album_ids(db, workspace_id, payload.album_ids)
        _sync_photo_albums(db, photo, albums, current_user.id)

    if payload.story_text is not None or payload.linked_memory_id is not None:
        linked_memory = _validate_memory_id(db, workspace_id, payload.linked_memory_id)
        existing_story = (
            db.query(PhotoStory)
            .filter(PhotoStory.photo_id == photo.id, PhotoStory.workspace_id == workspace_id)
            .order_by(PhotoStory.created_at.desc())
            .first()
        )
        if existing_story:
            if payload.story_text is not None and payload.story_text.strip():
                existing_story.story_text = payload.story_text.strip()
            if payload.linked_memory_id is not None:
                existing_story.memory_id = linked_memory.id if linked_memory else None
        elif (payload.story_text and payload.story_text.strip()) or linked_memory:
            db.add(
                PhotoStory(
                    workspace_id=workspace_id,
                    user_id=current_user.id,
                    photo_id=photo.id,
                    memory_id=linked_memory.id if linked_memory else None,
                    title=photo.title,
                    story_text=(payload.story_text or "").strip()
                    or (linked_memory.generated_story or linked_memory.transcript or linked_memory.title),
                    source="linked_memory" if linked_memory and not payload.story_text else "manual",
                )
            )

    db.commit()
    db.refresh(photo)
    dup_hashes = _duplicate_hashes(db, workspace_id)
    return await _serialize_photo(photo, db, dup_hashes)


@photos_router.delete("/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_photo(
    photo_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    photo = _owned_photo(photo_id, workspace_id, db)
    orig_path = photo.storage_path
    rest_path = photo.restored_storage_path
    db.delete(photo)
    db.commit()
    await delete_audio_file(orig_path)
    await delete_audio_file(rest_path)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@photos_router.post("/{photo_id}/favorite", response_model=PhotoResponse)
async def toggle_photo_favorite(
    photo_id: str,
    payload: Optional[PhotoFavoriteRequest] = None,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    photo = _owned_photo(photo_id, workspace_id, db)
    if payload is not None and payload.is_favorite is not None:
        photo.is_favorite = payload.is_favorite
    else:
        photo.is_favorite = not bool(photo.is_favorite)
    db.commit()
    db.refresh(photo)
    dup_hashes = _duplicate_hashes(db, workspace_id)
    return await _serialize_photo(photo, db, dup_hashes)


@photos_router.post(
    "/{photo_id}/stories",
    response_model=PhotoStoryResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_photo_story(
    photo_id: str,
    payload: PhotoStoryCreate,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    photo = _owned_photo(photo_id, workspace_id, db)
    linked_memory = _validate_memory_id(db, workspace_id, payload.memory_id)
    story = PhotoStory(
        workspace_id=workspace_id,
        user_id=current_user.id,
        photo_id=photo.id,
        memory_id=linked_memory.id if linked_memory else None,
        title=(payload.title or photo.title).strip()[:180],
        story_text=payload.story_text.strip(),
        language=payload.language.strip() or "en-IN",
        translated_text=payload.translated_text.strip() if payload.translated_text else None,
        translated_language=payload.translated_language.strip() if payload.translated_language else None,
        source=payload.source,
    )
    db.add(story)
    db.commit()
    db.refresh(story)
    return PhotoStoryResponse(
        id=story.id,
        photo_id=story.photo_id,
        workspace_id=story.workspace_id,
        user_id=story.user_id,
        memory_id=story.memory_id,
        memory_title=linked_memory.title if linked_memory else None,
        title=story.title,
        story_text=story.story_text,
        language=story.language,
        translated_text=story.translated_text,
        translated_language=story.translated_language,
        source=story.source,
        created_at=story.created_at,
        updated_at=story.updated_at,
    )


@photos_router.post("/{photo_id}/restored", response_model=PhotoResponse)
async def upload_restored_photo_copy(
    photo_id: str,
    file: UploadFile = File(...),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    photo = _owned_photo(photo_id, workspace_id, db)
    data, ext, mime_type = await validate_media_upload(file)
    if ext == ".pdf":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Restored image must be JPG, PNG, or WebP.",
        )
    old_path = photo.restored_storage_path
    new_path = build_storage_path(workspace_id, "derived", ext)
    await upload_audio_bytes(new_path, data, mime_type)
    photo.restored_storage_path = new_path
    db.commit()
    db.refresh(photo)
    if old_path:
        await delete_audio_file(old_path)
    dup_hashes = _duplicate_hashes(db, workspace_id)
    return await _serialize_photo(photo, db, dup_hashes)


# ─── Albums Endpoints (/api/albums) ──────────────────────────────────────────

async def _serialize_album(album: PhotoAlbum, db: Session) -> AlbumResponse:
    links = (
        db.query(AlbumPhoto.photo_id)
        .filter(AlbumPhoto.album_id == album.id, AlbumPhoto.workspace_id == album.workspace_id)
        .all()
    )
    photo_ids = [row[0] for row in links]
    cover_url: Optional[str] = None
    cover_id = album.cover_photo_id
    if not cover_id and photo_ids:
        first_photo = (
            db.query(FamilyPhoto.id, FamilyPhoto.storage_path)
            .filter(
                FamilyPhoto.workspace_id == album.workspace_id,
                FamilyPhoto.id.in_(photo_ids),
                FamilyPhoto.item_type == "photo",
            )
            .order_by(FamilyPhoto.created_at.desc())
            .first()
        )
        if first_photo:
            cover_id = first_photo[0]
            cover_url = await get_audio_url(first_photo[1])
    elif cover_id:
        cover_photo = (
            db.query(FamilyPhoto.storage_path)
            .filter(FamilyPhoto.id == cover_id, FamilyPhoto.workspace_id == album.workspace_id)
            .first()
        )
        if cover_photo:
            cover_url = await get_audio_url(cover_photo[0])

    return AlbumResponse(
        id=album.id,
        workspace_id=album.workspace_id,
        user_id=album.user_id,
        name=album.name,
        description=album.description,
        category=album.category,
        cover_photo_id=cover_id,
        cover_url=cover_url,
        photo_count=len(photo_ids),
        photo_ids=photo_ids,
        created_at=album.created_at,
        updated_at=album.updated_at,
    )


@albums_router.post("", response_model=AlbumResponse, status_code=status.HTTP_201_CREATED)
async def create_album(
    payload: AlbumCreateRequest,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    if payload.cover_photo_id:
        _owned_photo(payload.cover_photo_id, workspace_id, db)

    album = PhotoAlbum(
        workspace_id=workspace_id,
        user_id=current_user.id,
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        category=payload.category.strip() if payload.category else None,
        cover_photo_id=payload.cover_photo_id,
    )
    db.add(album)
    db.commit()
    db.refresh(album)
    return await _serialize_album(album, db)


@albums_router.get("", response_model=List[AlbumResponse])
async def list_albums(
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    albums = (
        db.query(PhotoAlbum)
        .filter(PhotoAlbum.workspace_id == workspace_id)
        .order_by(PhotoAlbum.created_at.desc())
        .all()
    )
    return [await _serialize_album(album, db) for album in albums]


@albums_router.put("/{album_id}", response_model=AlbumResponse)
async def update_album(
    album_id: str,
    payload: AlbumUpdateRequest,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    album = _owned_album(album_id, workspace_id, db)
    if payload.name is not None:
        album.name = payload.name.strip()
    if payload.description is not None:
        album.description = payload.description.strip() or None
    if payload.category is not None:
        album.category = payload.category.strip() or None
    if payload.cover_photo_id is not None:
        if payload.cover_photo_id.strip():
            _owned_photo(payload.cover_photo_id.strip(), workspace_id, db)
            album.cover_photo_id = payload.cover_photo_id.strip()
        else:
            album.cover_photo_id = None
    db.commit()
    db.refresh(album)
    return await _serialize_album(album, db)


@albums_router.delete("/{album_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_album(
    album_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    album = _owned_album(album_id, workspace_id, db)
    db.delete(album)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@albums_router.post("/{album_id}/photos", response_model=AlbumResponse)
async def add_photos_to_album(
    album_id: str,
    payload: AlbumAddPhotosRequest,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    album = _owned_album(album_id, workspace_id, db)
    clean_ids = list(dict.fromkeys([pid.strip() for pid in payload.photo_ids if pid.strip()]))
    if not clean_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least one photo_id.",
        )

    valid_photos = (
        db.query(FamilyPhoto)
        .filter(FamilyPhoto.workspace_id == workspace_id, FamilyPhoto.id.in_(clean_ids))
        .all()
    )
    if len(valid_photos) != len(clean_ids):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more photographs were not found in your family space.",
        )

    existing = {
        row[0]
        for row in db.query(AlbumPhoto.photo_id)
        .filter(AlbumPhoto.album_id == album.id, AlbumPhoto.workspace_id == workspace_id)
        .all()
    }
    for photo in valid_photos:
        if photo.id not in existing:
            db.add(
                AlbumPhoto(
                    workspace_id=workspace_id,
                    user_id=current_user.id,
                    album_id=album.id,
                    photo_id=photo.id,
                )
            )
            if not album.cover_photo_id and photo.item_type == "photo":
                album.cover_photo_id = photo.id

    db.commit()
    db.refresh(album)
    return await _serialize_album(album, db)


@albums_router.delete("/{album_id}/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_photo_from_album(
    album_id: str,
    photo_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    album = _owned_album(album_id, workspace_id, db)
    link = (
        db.query(AlbumPhoto)
        .filter(
            AlbumPhoto.album_id == album.id,
            AlbumPhoto.photo_id == photo_id,
            AlbumPhoto.workspace_id == workspace_id,
        )
        .first()
    )
    if not link:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Photograph is not in this album.",
        )
    db.delete(link)
    if album.cover_photo_id == photo_id:
        album.cover_photo_id = None
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
