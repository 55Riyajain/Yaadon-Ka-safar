from collections import defaultdict
from datetime import datetime, timedelta, timezone
import math
from typing import Any, Dict, List, Optional, Set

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
from sqlalchemy import extract, func, or_
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.family import FamilyMember
from app.models.memory import Memory
from app.models.photos import FamilyPhoto
from app.models.timeline import (
    EventFamilyMember,
    EventMemory,
    EventPhoto,
    FamilyEvent,
    TIMELINE_EVENT_CATEGORIES,
)
from app.models.user import User
from app.routes.memories import serialize_memory
from app.schemas.memory import TimelineGroup, TimelineResponse
from app.schemas.timeline_events import (
    AttachEventMemoryRequest,
    EventClassifyRequest,
    EventMemberSummary,
    EventMemorySummary,
    EventPhotoResponse,
    EventStoryGenerateRequest,
    FamilyEventCreate,
    FamilyEventResponse,
    FamilyEventUpdate,
    PaginatedTimelineEventsResponse,
    SummarizeMilestonesRequest,
    TimelineCategoryCount,
    TimelineOverviewStats,
    TimelineYearCount,
)
from app.services import sarvam_prism
from app.services.story_generator import _parse_json_object, _sarvam_chat_completion
from app.utils.dependencies import get_current_user, require_user_family
from app.utils.storage import (
    build_storage_path,
    delete_audio_file,
    get_audio_url,
    upload_audio_bytes,
    validate_media_upload,
)

router = APIRouter(prefix="/api/timeline", tags=["Family Timeline"])


# ─── Existing Memory Timeline Endpoint (Preserved) ───────────────────────────

@router.get("", response_model=TimelineResponse)
async def get_family_timeline(
    member_id: Optional[str] = Query(default=None),
    year: Optional[int] = Query(default=None, ge=1850, le=2100),
    order: str = Query(default="asc", pattern="^(asc|desc)$"),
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
    if year:
        query = query.filter(extract("year", Memory.memory_date) == year)

    sort_col = Memory.memory_date.asc() if order == "asc" else Memory.memory_date.desc()
    memories = query.order_by(sort_col, Memory.created_at.asc()).all()

    grouped: dict[int, list] = defaultdict(list)
    for memory in memories:
        grouped[memory.memory_date.year].append(await serialize_memory(memory))

    years = sorted(grouped.keys(), reverse=(order == "desc"))
    groups = [TimelineGroup(year=y, memories=grouped[y]) for y in years]

    return TimelineResponse(total=len(memories), order=order, groups=groups)


# ─── Feature 05 Helpers ──────────────────────────────────────────────────────

def _derive_city(location: Optional[str], explicit_city: Optional[str]) -> Optional[str]:
    if explicit_city and explicit_city.strip():
        return explicit_city.strip()[:120]
    if location and location.strip():
        return location.split(",")[0].strip()[:120] or None
    return None


def _owned_event(event_id: str, workspace_id: str, db: Session) -> FamilyEvent:
    ev = (
        db.query(FamilyEvent)
        .filter(FamilyEvent.id == event_id, FamilyEvent.workspace_id == workspace_id)
        .first()
    )
    if not ev:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Timeline event not found.",
        )
    return ev


def _validate_members(db: Session, workspace_id: str, member_ids: List[str]) -> List[FamilyMember]:
    clean = list(dict.fromkeys([mid.strip() for mid in member_ids if str(mid).strip()]))
    if not clean:
        return []
    rows = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == workspace_id, FamilyMember.id.in_(clean))
        .all()
    )
    if len(rows) != len(clean):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more selected family members were not found in this workspace.",
        )
    return rows


def _validate_memories(db: Session, workspace_id: str, memory_ids: List[str]) -> List[Memory]:
    clean = list(dict.fromkeys([mid.strip() for mid in memory_ids if str(mid).strip()]))
    if not clean:
        return []
    rows = (
        db.query(Memory)
        .filter(Memory.family_id == workspace_id, Memory.id.in_(clean))
        .all()
    )
    if len(rows) != len(clean):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more selected memories were not found in this workspace.",
        )
    return rows


def _sync_event_members(
    db: Session,
    event: FamilyEvent,
    members: List[FamilyMember],
    user_id: str,
) -> None:
    db.query(EventFamilyMember).filter(
        EventFamilyMember.event_id == event.id,
        EventFamilyMember.workspace_id == event.workspace_id,
    ).delete(synchronize_session=False)
    for m in members:
        db.add(
            EventFamilyMember(
                workspace_id=event.workspace_id,
                user_id=user_id,
                event_id=event.id,
                family_member_id=m.id,
            )
        )


def _sync_event_memories(
    db: Session,
    event: FamilyEvent,
    memories: List[Memory],
    user_id: str,
) -> None:
    db.query(EventMemory).filter(
        EventMemory.event_id == event.id,
        EventMemory.workspace_id == event.workspace_id,
    ).delete(synchronize_session=False)
    for mem in memories:
        db.add(
            EventMemory(
                workspace_id=event.workspace_id,
                user_id=user_id,
                event_id=event.id,
                memory_id=mem.id,
            )
        )


def _compute_overview(db: Session, workspace_id: str) -> TimelineOverviewStats:
    total_events = (
        db.query(func.count(FamilyEvent.id))
        .filter(FamilyEvent.workspace_id == workspace_id)
        .scalar()
        or 0
    )
    total_milestones = (
        db.query(func.count(FamilyEvent.id))
        .filter(FamilyEvent.workspace_id == workspace_id, FamilyEvent.is_milestone.is_(True))
        .scalar()
        or 0
    )
    year_bounds = (
        db.query(func.min(FamilyEvent.year), func.max(FamilyEvent.year))
        .filter(FamilyEvent.workspace_id == workspace_id)
        .first()
    )
    earliest = year_bounds[0] if year_bounds else None
    latest = year_bounds[1] if year_bounds else None
    years_covered = (latest - earliest + 1) if (earliest is not None and latest is not None) else 0

    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    recent_count = (
        db.query(func.count(FamilyEvent.id))
        .filter(FamilyEvent.workspace_id == workspace_id, FamilyEvent.created_at >= cutoff)
        .scalar()
        or 0
    )

    return TimelineOverviewStats(
        total_events=total_events,
        total_milestones=total_milestones,
        years_covered=years_covered,
        earliest_year=earliest,
        latest_year=latest,
        recent_events_count=recent_count,
    )


async def _serialize_event(
    event: FamilyEvent,
    db: Session,
    member_map: Optional[Dict[str, FamilyMember]] = None,
    memory_map: Optional[Dict[str, Memory]] = None,
    gallery_map: Optional[Dict[str, FamilyPhoto]] = None,
) -> FamilyEventResponse:
    if member_map is None:
        m_ids = [link.family_member_id for link in event.member_links]
        rows = (
            db.query(FamilyMember)
            .filter(FamilyMember.family_id == event.workspace_id, FamilyMember.id.in_(m_ids))
            .all()
            if m_ids
            else []
        )
        member_map = {m.id: m for m in rows}

    if memory_map is None:
        mem_ids = [link.memory_id for link in event.memory_links]
        rows = (
            db.query(Memory)
            .options(joinedload(Memory.family_member))
            .filter(Memory.family_id == event.workspace_id, Memory.id.in_(mem_ids))
            .all()
            if mem_ids
            else []
        )
        memory_map = {m.id: m for m in rows}

    if gallery_map is None:
        p_ids = [p.photo_id for p in event.photos if p.photo_id]
        rows = (
            db.query(FamilyPhoto)
            .filter(FamilyPhoto.workspace_id == event.workspace_id, FamilyPhoto.id.in_(p_ids))
            .all()
            if p_ids
            else []
        )
        gallery_map = {p.id: p for p in rows}

    members_out: List[EventMemberSummary] = []
    for link in event.member_links:
        m = member_map.get(link.family_member_id)
        if not m:
            continue
        avatar = await get_audio_url(m.photo_storage_path) if m.photo_storage_path else m.photo_url
        members_out.append(
            EventMemberSummary(
                family_member_id=m.id,
                name=m.name,
                relation=m.relation,
                generation=m.generation,
                photo_url=avatar,
            )
        )

    photos_out: List[EventPhotoResponse] = []
    for p in event.photos:
        media_url = None
        if p.storage_path:
            media_url = await get_audio_url(p.storage_path)
        elif p.photo_id and p.photo_id in gallery_map:
            media_url = await get_audio_url(gallery_map[p.photo_id].storage_path)
        else:
            media_url = p.photo_url
        photos_out.append(
            EventPhotoResponse(
                id=p.id,
                event_id=p.event_id,
                photo_id=p.photo_id,
                media_url=media_url,
                caption=p.caption,
                mime_type=p.mime_type,
                file_size=p.file_size or 0,
                created_at=p.created_at,
            )
        )

    memories_out: List[EventMemorySummary] = []
    for link in event.memory_links:
        mem = memory_map.get(link.memory_id)
        if not mem:
            continue
        memories_out.append(
            EventMemorySummary(
                memory_id=mem.id,
                title=mem.title,
                memory_date=mem.memory_date.isoformat() if mem.memory_date else None,
                member_name=mem.family_member.name if getattr(mem, "family_member", None) else None,
                language=mem.language,
                summary=mem.summary or (mem.generated_story or mem.transcript or "")[:220],
            )
        )

    return FamilyEventResponse(
        id=event.id,
        workspace_id=event.workspace_id,
        user_id=event.user_id,
        title=event.title,
        category=event.category,
        event_date=event.event_date,
        year=event.year,
        location=event.location,
        city=event.city,
        generation=event.generation,
        description=event.description,
        ai_story=event.ai_story,
        ai_summary=event.ai_summary,
        translated_description=event.translated_description,
        translated_language=event.translated_language,
        is_milestone=bool(event.is_milestone),
        source=event.source or "manual",
        family_members=members_out,
        photos=photos_out,
        memories=memories_out,
        created_at=event.created_at,
        updated_at=event.updated_at or event.created_at,
    )


# ─── Required Feature 05 Timeline Event Endpoints ────────────────────────────

@router.post("/events", response_model=FamilyEventResponse, status_code=status.HTTP_201_CREATED)
async def create_timeline_event(
    payload: FamilyEventCreate,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    members = _validate_members(db, workspace_id, payload.family_member_ids)
    memories = _validate_memories(db, workspace_id, payload.memory_ids)
    clean_photo_ids = list(dict.fromkeys([pid.strip() for pid in payload.photo_ids if pid.strip()]))
    gallery_photos = (
        db.query(FamilyPhoto)
        .filter(FamilyPhoto.workspace_id == workspace_id, FamilyPhoto.id.in_(clean_photo_ids))
        .all()
        if clean_photo_ids
        else []
    )
    if len(gallery_photos) != len(clean_photo_ids):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more linked gallery photographs were not found.",
        )

    event = FamilyEvent(
        workspace_id=workspace_id,
        user_id=current_user.id,
        title=payload.title.strip(),
        category=payload.category,
        event_date=payload.event_date,
        year=payload.event_date.year,
        location=payload.location.strip() if payload.location else None,
        city=_derive_city(payload.location, payload.city),
        generation=payload.generation.strip() if payload.generation else None,
        description=payload.description.strip() if payload.description else None,
        is_milestone=payload.is_milestone,
        source=payload.source,
    )
    db.add(event)
    db.flush()

    _sync_event_members(db, event, members, current_user.id)
    _sync_event_memories(db, event, memories, current_user.id)

    for gp in gallery_photos:
        db.add(
            EventPhoto(
                workspace_id=workspace_id,
                user_id=current_user.id,
                event_id=event.id,
                photo_id=gp.id,
                caption=gp.title,
                mime_type=gp.mime_type,
                file_size=gp.file_size or 0,
            )
        )

    db.commit()
    db.refresh(event)
    return await _serialize_event(event, db)


@router.get("/events", response_model=PaginatedTimelineEventsResponse)
async def list_timeline_events(
    year: Optional[int] = Query(default=None, ge=1700, le=2100),
    member_id: Optional[str] = Query(default=None, max_length=36),
    category: Optional[str] = Query(default=None, max_length=48),
    city: Optional[str] = Query(default=None, max_length=120),
    generation: Optional[str] = Query(default=None, max_length=64),
    search: Optional[str] = Query(default=None, max_length=200),
    order: str = Query(default="asc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    query = db.query(FamilyEvent).filter(FamilyEvent.workspace_id == workspace_id)

    if year is not None:
        query = query.filter(FamilyEvent.year == year)
    if category and category.strip():
        query = query.filter(FamilyEvent.category == category.strip())
    if city and city.strip():
        city_like = f"%{city.strip()}%"
        query = query.filter(
            or_(FamilyEvent.city.ilike(city_like), FamilyEvent.location.ilike(city_like))
        )
    if generation and generation.strip():
        query = query.filter(FamilyEvent.generation.ilike(f"%{generation.strip()}%"))
    if member_id and member_id.strip():
        query = query.join(
            EventFamilyMember, EventFamilyMember.event_id == FamilyEvent.id
        ).filter(
            EventFamilyMember.workspace_id == workspace_id,
            EventFamilyMember.family_member_id == member_id.strip(),
        )
    if search and search.strip():
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                FamilyEvent.title.ilike(q),
                FamilyEvent.description.ilike(q),
                FamilyEvent.ai_story.ilike(q),
                FamilyEvent.ai_summary.ilike(q),
                FamilyEvent.location.ilike(q),
                FamilyEvent.city.ilike(q),
                FamilyEvent.category.ilike(q),
            )
        )

    total = query.distinct().count()
    total_pages = max(1, math.ceil(total / page_size))

    sort_col = FamilyEvent.event_date.asc() if order == "asc" else FamilyEvent.event_date.desc()
    rows = (
        query.distinct()
        .order_by(sort_col, FamilyEvent.created_at.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    all_members = {
        m.id: m
        for m in db.query(FamilyMember).filter(FamilyMember.family_id == workspace_id).all()
    }
    all_memories = {
        m.id: m
        for m in db.query(Memory)
        .options(joinedload(Memory.family_member))
        .filter(Memory.family_id == workspace_id)
        .all()
    }
    all_gallery = {
        p.id: p
        for p in db.query(FamilyPhoto).filter(FamilyPhoto.workspace_id == workspace_id).all()
    }

    items = [
        await _serialize_event(ev, db, all_members, all_memories, all_gallery)
        for ev in rows
    ]
    overview = _compute_overview(db, workspace_id)

    return PaginatedTimelineEventsResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        order=order,
        overview=overview,
    )


@router.get("/events/{event_id}", response_model=FamilyEventResponse)
async def get_timeline_event(
    event_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    event = _owned_event(event_id, workspace_id, db)
    return await _serialize_event(event, db)


@router.put("/events/{event_id}", response_model=FamilyEventResponse)
async def update_timeline_event(
    event_id: str,
    payload: FamilyEventUpdate,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    event = _owned_event(event_id, workspace_id, db)

    if payload.title is not None:
        event.title = payload.title.strip()
    if payload.category is not None:
        event.category = payload.category
    if payload.event_date is not None:
        event.event_date = payload.event_date
        event.year = payload.event_date.year
    if payload.location is not None:
        event.location = payload.location.strip() or None
        if payload.city is None:
            event.city = _derive_city(event.location, None)
    if payload.city is not None:
        event.city = payload.city.strip() or None
    if payload.generation is not None:
        event.generation = payload.generation.strip() or None
    if payload.description is not None:
        event.description = payload.description.strip() or None
    if payload.ai_story is not None:
        event.ai_story = payload.ai_story.strip() or None
    if payload.ai_summary is not None:
        event.ai_summary = payload.ai_summary.strip() or None
    if payload.translated_description is not None:
        event.translated_description = payload.translated_description.strip() or None
    if payload.translated_language is not None:
        event.translated_language = payload.translated_language.strip() or None
    if payload.is_milestone is not None:
        event.is_milestone = payload.is_milestone

    if payload.family_member_ids is not None:
        members = _validate_members(db, workspace_id, payload.family_member_ids)
        _sync_event_members(db, event, members, current_user.id)

    if payload.memory_ids is not None:
        memories = _validate_memories(db, workspace_id, payload.memory_ids)
        _sync_event_memories(db, event, memories, current_user.id)

    db.commit()
    db.refresh(event)
    return await _serialize_event(event, db)


@router.delete("/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_timeline_event(
    event_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    event = _owned_event(event_id, workspace_id, db)
    storage_paths = [p.storage_path for p in event.photos if p.storage_path]
    db.delete(event)
    db.commit()
    for path in storage_paths:
        await delete_audio_file(path)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/years", response_model=List[TimelineYearCount])
def list_timeline_years(
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(FamilyEvent.year, func.count(FamilyEvent.id))
        .filter(FamilyEvent.workspace_id == workspace_id)
        .group_by(FamilyEvent.year)
        .order_by(FamilyEvent.year.asc())
        .all()
    )
    return [TimelineYearCount(year=r[0], count=r[1]) for r in rows]


@router.get("/categories", response_model=List[TimelineCategoryCount])
def list_timeline_categories(
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    counts = dict(
        db.query(FamilyEvent.category, func.count(FamilyEvent.id))
        .filter(FamilyEvent.workspace_id == workspace_id)
        .group_by(FamilyEvent.category)
        .all()
    )
    return [
        TimelineCategoryCount(category=cat, count=counts.get(cat, 0))
        for cat in TIMELINE_EVENT_CATEGORIES
    ]


@router.get("/family-member/{member_id}", response_model=List[FamilyEventResponse])
async def list_events_for_family_member(
    member_id: str,
    order: str = Query(default="asc", pattern="^(asc|desc)$"),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    member = (
        db.query(FamilyMember)
        .filter(FamilyMember.id == member_id, FamilyMember.family_id == workspace_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Family member not found.")

    sort_col = FamilyEvent.event_date.asc() if order == "asc" else FamilyEvent.event_date.desc()
    rows = (
        db.query(FamilyEvent)
        .join(EventFamilyMember, EventFamilyMember.event_id == FamilyEvent.id)
        .filter(
            FamilyEvent.workspace_id == workspace_id,
            EventFamilyMember.workspace_id == workspace_id,
            EventFamilyMember.family_member_id == member.id,
        )
        .order_by(sort_col, FamilyEvent.created_at.asc())
        .all()
    )
    return [await _serialize_event(ev, db) for ev in rows]


@router.post("/events/{event_id}/photos", response_model=FamilyEventResponse)
async def add_event_photos(
    event_id: str,
    files: Optional[List[UploadFile]] = File(default=None),
    photo_id: Optional[str] = Form(default=None),
    caption: Optional[str] = Form(default=None),
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    event = _owned_event(event_id, workspace_id, db)

    if not files and not (photo_id and photo_id.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Attach at least one image file or provide an existing gallery photo_id.",
        )

    if photo_id and photo_id.strip():
        gp = (
            db.query(FamilyPhoto)
            .filter(FamilyPhoto.id == photo_id.strip(), FamilyPhoto.workspace_id == workspace_id)
            .first()
        )
        if not gp:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gallery photograph not found.")
        exists = (
            db.query(EventPhoto)
            .filter(EventPhoto.event_id == event.id, EventPhoto.photo_id == gp.id)
            .first()
        )
        if not exists:
            db.add(
                EventPhoto(
                    workspace_id=workspace_id,
                    user_id=current_user.id,
                    event_id=event.id,
                    photo_id=gp.id,
                    caption=(caption or gp.title or "")[:240] or None,
                    mime_type=gp.mime_type,
                    file_size=gp.file_size or 0,
                )
            )

    if files:
        if len(files) > 10:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You can upload up to 10 photographs per event at once.",
            )
        for upload in files:
            data, ext, mime_type = await validate_media_upload(upload)
            if ext == ".pdf":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Event photographs must be JPG, PNG, or WebP.",
                )
            storage_path = build_storage_path(workspace_id, "events", ext)
            await upload_audio_bytes(storage_path, data, mime_type)
            db.add(
                EventPhoto(
                    workspace_id=workspace_id,
                    user_id=current_user.id,
                    event_id=event.id,
                    storage_path=storage_path,
                    caption=(caption or upload.filename or event.title)[:240],
                    mime_type=mime_type,
                    file_size=len(data),
                )
            )

    db.commit()
    db.refresh(event)
    return await _serialize_event(event, db)


@router.delete("/events/{event_id}/photos/{event_photo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_event_photo(
    event_id: str,
    event_photo_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    event = _owned_event(event_id, workspace_id, db)
    photo_row = (
        db.query(EventPhoto)
        .filter(
            EventPhoto.id == event_photo_id,
            EventPhoto.event_id == event.id,
            EventPhoto.workspace_id == workspace_id,
        )
        .first()
    )
    if not photo_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event photo not found.")
    sp = photo_row.storage_path
    db.delete(photo_row)
    db.commit()
    if sp:
        await delete_audio_file(sp)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/events/{event_id}/memories", response_model=FamilyEventResponse)
async def connect_event_memory(
    event_id: str,
    payload: AttachEventMemoryRequest,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    event = _owned_event(event_id, workspace_id, db)
    memories = _validate_memories(db, workspace_id, [payload.memory_id])
    mem = memories[0]

    existing = (
        db.query(EventMemory)
        .filter(
            EventMemory.event_id == event.id,
            EventMemory.memory_id == mem.id,
            EventMemory.workspace_id == workspace_id,
        )
        .first()
    )
    if not existing:
        db.add(
            EventMemory(
                workspace_id=workspace_id,
                user_id=current_user.id,
                event_id=event.id,
                memory_id=mem.id,
                note=payload.note.strip() if payload.note else None,
            )
        )
        db.commit()
        db.refresh(event)
    return await _serialize_event(event, db)


@router.delete("/events/{event_id}/memories/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
def disconnect_event_memory(
    event_id: str,
    memory_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    event = _owned_event(event_id, workspace_id, db)
    link = (
        db.query(EventMemory)
        .filter(
            EventMemory.event_id == event.id,
            EventMemory.memory_id == memory_id,
            EventMemory.workspace_id == workspace_id,
        )
        .first()
    )
    if not link:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Linked memory not found.")
    db.delete(link)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ─── Sarvam AI Timeline Intelligence ─────────────────────────────────────────

@router.post("/events/{event_id}/story/generate")
async def generate_event_story(
    event_id: str,
    payload: EventStoryGenerateRequest,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Generate a heartfelt event story & concise milestone summary strictly from verified event facts."""
    event = _owned_event(event_id, workspace_id, db)
    member_rows = (
        db.query(FamilyMember)
        .join(EventFamilyMember, EventFamilyMember.family_member_id == FamilyMember.id)
        .filter(EventFamilyMember.event_id == event.id, FamilyMember.family_id == workspace_id)
        .all()
    )
    memory_rows = (
        db.query(Memory)
        .join(EventMemory, EventMemory.memory_id == Memory.id)
        .filter(EventMemory.event_id == event.id, Memory.family_id == workspace_id)
        .all()
    )

    facts = [
        f"Event title: {event.title}",
        f"Category: {event.category}",
        f"Date: {event.event_date.isoformat()}",
        f"Location: {event.location or event.city}" if (event.location or event.city) else "",
        f"Generation: {event.generation}" if event.generation else "",
        f"Family members involved: {', '.join(m.name for m in member_rows)}" if member_rows else "",
        f"Description: {event.description}" if event.description else "",
    ]
    if memory_rows:
        mem_text = "\n".join(
            f"- {m.title}: {(m.summary or m.generated_story or m.transcript or '')[:300]}"
            for m in memory_rows[:5]
        )
        facts.append(f"Connected memories:\n{mem_text}")

    joined = "\n".join(f for f in facts if f)
    system_prompt = (
        "You are a warm, truthful family archivist for 'Yaadon Ka Safar'. "
        "Return ONLY valid JSON with keys: {\"summary\": string, \"story\": string}. "
        "STRICT RULES:\n"
        "1. Use ONLY the verified event facts and connected memories supplied.\n"
        "2. NEVER invent dates, people, places, speeches, or events not present in the source.\n"
        "3. 'summary' must be 1 concise sentence. 'story' must be 1 to 2 warm archival paragraphs.\n"
        "4. Write in the exact language specified by the language code."
    )
    user_prompt = f"Target language code: {payload.language_code}\n\nVerified event details:\n{joined}"

    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.2,
        max_tokens=600,
        service_key="sarvam_105b",
        db=db,
        user_id=current_user.id,
        family_id=workspace_id,
    )
    parsed = _parse_json_object(result["content"])
    summary = str(parsed.get("summary") or "").strip()[:500]
    story = str(parsed.get("story") or result["content"]).strip()[:4000]

    if payload.save:
        event.ai_story = story
        event.ai_summary = summary or None
        event.source = "sarvam_105b"
        db.commit()

    return {
        "event_id": event.id,
        "summary": summary,
        "story": story,
        "model": result["model"],
    }


@router.post("/ai/classify")
async def classify_event_category(
    payload: EventClassifyRequest,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Classify a family event description into one of the timeline categories via Sarvam Prism."""
    text = f"{payload.title or ''}\n{payload.description}".strip()
    questions = {
        "category": {
            "type": "choice",
            "instructions": "Select the single best timeline category for this family event.",
            "criteria": {
                "Birthday": "Birth, birthday party, or turning a milestone age.",
                "Wedding": "Marriage ceremony, engagement, or wedding reception.",
                "Anniversary": "Wedding or family anniversary celebration.",
                "Family Trip": "Vacation, pilgrimage, train journey, or holiday travel.",
                "Festival": "Diwali, Holi, Eid, Christmas, Pongal, Onam, or cultural festival.",
                "Graduation": "School, college, or degree graduation or academic milestone.",
                "Family Reunion": "Gathering of extended family members or relatives.",
                "Life Milestone": "New home, career achievement, birth of a child, or major turning point.",
                "Other": "Any other family moment.",
            },
        },
        "is_major_milestone": {
            "type": "noul",
            "instructions": "Is this a major life milestone worth highlighting on the family timeline?",
        },
    }
    try:
        res = await sarvam_prism.evaluate_decisions(
            state=text,
            questions=questions,
            db=db,
            user_id=current_user.id,
            family_id=workspace_id,
        )
    except HTTPException:
        raise

    chosen = "Life Milestone"
    is_milestone = True
    if isinstance(res, dict):
        decisions = res.get("decisions") or res.get("results") or res
        if isinstance(decisions, dict):
            cat_node = decisions.get("category")
            if isinstance(cat_node, dict):
                raw = str(cat_node.get("value") or cat_node.get("choice") or cat_node.get("decision") or "")
                if raw in TIMELINE_EVENT_CATEGORIES:
                    chosen = raw
            elif isinstance(cat_node, str) and cat_node in TIMELINE_EVENT_CATEGORIES:
                chosen = cat_node

            ms_node = decisions.get("is_major_milestone")
            if isinstance(ms_node, dict):
                val = ms_node.get("value")
                if isinstance(val, bool):
                    is_milestone = val
                elif isinstance(val, str):
                    is_milestone = val.lower() in {"yes", "true", "1"}

    return {
        "category": chosen,
        "is_milestone": is_milestone,
        "raw": res,
    }


@router.post("/ai/summarize-milestones")
async def summarize_family_milestones(
    payload: SummarizeMilestonesRequest,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Summarize and chronologically organize verified family timeline events via Sarvam 105B."""
    query = db.query(FamilyEvent).filter(FamilyEvent.workspace_id == workspace_id)
    if payload.event_ids:
        query = query.filter(FamilyEvent.id.in_(payload.event_ids[:40]))
    if payload.generation and payload.generation.strip():
        query = query.filter(FamilyEvent.generation.ilike(f"%{payload.generation.strip()}%"))

    rows = query.order_by(FamilyEvent.event_date.asc()).limit(40).all()
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one family event before generating a milestone summary.",
        )

    blocks = [
        f"- {ev.event_date.isoformat()} | {ev.title} ({ev.category})"
        + (f" | {ev.location or ev.city}" if (ev.location or ev.city) else "")
        + (f" | Gen: {ev.generation}" if ev.generation else "")
        + (f" — {(ev.description or '')[:220]}" if ev.description else "")
        for ev in rows
    ]

    system_prompt = (
        "You are a respectful family historian for 'Yaadon Ka Safar'. "
        "Organize and summarize the supplied family events in strict chronological order into 1 warm overview paragraph "
        "followed by short bulleted milestone highlights. "
        "STRICT RULES:\n"
        "1. Use ONLY the verified event titles, dates, locations, and descriptions provided.\n"
        "2. NEVER invent event dates, relatives, or fictional family history.\n"
        "3. Write in the target language code."
    )
    user_prompt = (
        f"Target language code: {payload.language_code}\n\n"
        "Verified timeline events (chronological):\n" + "\n".join(blocks)
    )

    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.15,
        max_tokens=700,
        service_key="sarvam_105b",
        db=db,
        user_id=current_user.id,
        family_id=workspace_id,
    )
    return {
        "summary": result["content"],
        "events_count": len(rows),
        "earliest_date": rows[0].event_date.isoformat(),
        "latest_date": rows[-1].event_date.isoformat(),
        "model": result["model"],
    }
