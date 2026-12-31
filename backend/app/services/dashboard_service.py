import json
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.family import Family, FamilyMember, FamilyRelationship, FamilyReminder
from app.models.gallery import GalleryItem
from app.models.memory import Memory
from app.models.photos import FamilyPhoto
from app.models.timeline import FamilyEvent
from app.routes.family_tree import _compute_dynamic_generations
from app.schemas.dashboard import (
    DashboardActivityItem,
    DashboardHighlightsResponse,
    DashboardMemoryItem,
    DashboardPhotoItem,
    DashboardRouteResponse,
    DashboardSummaryResponse,
    DashboardUpcomingEventItem,
    PaginatedActivitiesResponse,
    PaginatedMemoriesResponse,
    PaginatedPhotosResponse,
)
from app.services import sarvam_prism
from app.services.story_generator import _parse_json_object, _sarvam_chat_completion
from app.utils.config import get_settings
from app.utils.storage import get_audio_url

_ROUTE_META: Dict[str, Tuple[str, str]] = {
    "record_memory": ("/record", "Record a Memory"),
    "photo_gallery": ("/gallery", "Family Photo Gallery"),
    "family_tree": ("/members", "Family Tree"),
    "family_timeline": ("/timeline", "Family Timeline"),
    "ask_history": ("/ask-history", "Ask Family History AI"),
    "memory_library": ("/library", "Memory Library"),
    "settings": ("/settings", "Settings & Exports"),
}

_RECURRING_EVENT_CATEGORIES = {"birthday", "anniversary", "festival"}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_utc(dt: Optional[datetime]) -> datetime:
    if dt is None:
        return _utcnow()
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _format_time_ago(dt: Optional[datetime]) -> str:
    if dt is None:
        return "Recently"
    now = _utcnow()
    delta = now - _ensure_utc(dt)
    seconds = int(max(delta.total_seconds(), 0))
    if seconds < 60:
        return "Just now"
    minutes = seconds // 60
    if minutes < 60:
        return f"{minutes}m ago"
    hours = minutes // 60
    if hours < 24:
        return f"{hours}h ago"
    days = hours // 24
    if days == 1:
        return "Yesterday"
    if days < 30:
        return f"{days}d ago"
    months = days // 30
    if months < 12:
        return f"{months}mo ago"
    years = months // 12
    return f"{years}y ago"


def _format_days_away(days_away: int) -> str:
    if days_away == 0:
        return "Today"
    if days_away == 1:
        return "Tomorrow"
    if days_away < 30:
        return f"In {days_away} days"
    months = round(days_away / 30)
    return "In 1 month" if months == 1 else f"In {months} months"


def _next_annual_occurrence(source_date: date, today: date) -> date:
    """Safely project a month/day onto the current or next year (handles Feb 29)."""
    for year_offset in (0, 1):
        target_year = today.year + year_offset
        try:
            candidate = date(target_year, source_date.month, source_date.day)
        except ValueError:
            # Handle Feb 29 on non-leap years as Feb 28
            candidate = date(target_year, 2, 28)
        if candidate >= today:
            return candidate
    return source_date


def _parse_json_list(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x).strip() for x in parsed if str(x).strip()]
    except (TypeError, ValueError):
        pass
    return []


async def _safe_signed_url(storage_path: Optional[str]) -> Optional[str]:
    if not storage_path:
        return None
    try:
        return await get_audio_url(storage_path)
    except Exception:
        return None


def get_dashboard_summary(db: Session, family_id: str) -> DashboardSummaryResponse:
    family = db.query(Family).filter(Family.id == family_id).first()
    family_name = family.name if family else "Your Family Space"

    total_members = (
        db.query(func.count(FamilyMember.id))
        .filter(FamilyMember.family_id == family_id)
        .scalar()
        or 0
    )
    total_memories = (
        db.query(func.count(Memory.id))
        .filter(Memory.family_id == family_id)
        .scalar()
        or 0
    )
    total_family_photos = (
        db.query(func.count(FamilyPhoto.id))
        .filter(FamilyPhoto.workspace_id == family_id)
        .scalar()
        or 0
    )
    total_legacy_photos = (
        db.query(func.count(GalleryItem.id))
        .filter(GalleryItem.family_id == family_id)
        .scalar()
        or 0
    )
    total_events = (
        db.query(func.count(FamilyEvent.id))
        .filter(FamilyEvent.workspace_id == family_id)
        .scalar()
        or 0
    )
    total_relationships = (
        db.query(func.count(FamilyRelationship.id))
        .filter(FamilyRelationship.family_id == family_id)
        .scalar()
        or 0
    )

    # Calculate true generation count from family graph & relationships
    members = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == family_id)
        .all()
    )
    edges = (
        db.query(FamilyRelationship)
        .filter(FamilyRelationship.family_id == family_id)
        .all()
    )
    if members:
        levels = _compute_dynamic_generations(members, edges)
        total_generations = len(set(levels.values())) if levels else 1
    else:
        total_generations = 0

    return DashboardSummaryResponse(
        family_id=family_id,
        family_name=family_name,
        total_family_members=int(total_members),
        total_memories=int(total_memories),
        total_photos=int(total_family_photos) + int(total_legacy_photos),
        total_generations=int(total_generations),
        total_events=int(total_events),
        total_relationships=int(total_relationships),
        generated_at=_utcnow(),
    )


def get_recent_memories(
    db: Session,
    family_id: str,
    limit: int = 6,
    offset: int = 0,
) -> PaginatedMemoriesResponse:
    total = (
        db.query(func.count(Memory.id))
        .filter(Memory.family_id == family_id)
        .scalar()
        or 0
    )
    rows = (
        db.query(Memory)
        .filter(Memory.family_id == family_id)
        .order_by(Memory.created_at.desc(), Memory.memory_date.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    member_ids = {m.family_member_id for m in rows if m.family_member_id}
    member_map: Dict[str, str] = {}
    if member_ids:
        member_rows = (
            db.query(FamilyMember.id, FamilyMember.name)
            .filter(FamilyMember.family_id == family_id, FamilyMember.id.in_(member_ids))
            .all()
        )
        member_map = {mid: name for mid, name in member_rows}

    items: List[DashboardMemoryItem] = []
    for m in rows:
        excerpt = (m.generated_story or m.description or m.transcript or "").strip()
        if len(excerpt) > 220:
            excerpt = excerpt[:217].rstrip() + "..."
        items.append(
            DashboardMemoryItem(
                id=m.id,
                title=m.title,
                description=excerpt or None,
                ai_summary=None,
                category=m.category,
                language=m.language,
                location=m.location,
                memory_date=m.memory_date,
                year=m.memory_date.year if m.memory_date else None,
                family_member_id=m.family_member_id,
                member_name=member_map.get(m.family_member_id) if m.family_member_id else None,
                image_url=None,
                has_audio=bool(m.original_audio_path or m.original_audio_url or m.narrated_audio_path),
                is_favorite=bool(m.is_favorite),
                duration_sec=int(m.duration_sec or 0),
                created_at=_ensure_utc(m.created_at),
            )
        )

    return PaginatedMemoriesResponse(
        items=items,
        total=int(total),
        limit=limit,
        offset=offset,
        has_more=(offset + len(items)) < int(total),
    )


async def get_recent_photos(
    db: Session,
    family_id: str,
    limit: int = 8,
    offset: int = 0,
) -> PaginatedPhotosResponse:
    total_v2 = (
        db.query(func.count(FamilyPhoto.id))
        .filter(FamilyPhoto.workspace_id == family_id)
        .scalar()
        or 0
    )
    total_legacy = (
        db.query(func.count(GalleryItem.id))
        .filter(GalleryItem.family_id == family_id)
        .scalar()
        or 0
    )
    total = int(total_v2) + int(total_legacy)

    fetch_cap = offset + limit
    v2_rows = (
        db.query(FamilyPhoto)
        .filter(FamilyPhoto.workspace_id == family_id)
        .order_by(FamilyPhoto.created_at.desc())
        .limit(fetch_cap)
        .all()
    )
    legacy_rows = (
        db.query(GalleryItem)
        .filter(GalleryItem.family_id == family_id)
        .order_by(GalleryItem.created_at.desc())
        .limit(fetch_cap)
        .all()
    )

    member_ids = {gi.family_member_id for gi in legacy_rows if gi.family_member_id}
    member_map: Dict[str, str] = {}
    if member_ids:
        for mid, name in (
            db.query(FamilyMember.id, FamilyMember.name)
            .filter(FamilyMember.family_id == family_id, FamilyMember.id.in_(member_ids))
            .all()
        ):
            member_map[mid] = name

    combined: List[Tuple[datetime, Dict[str, Any]]] = []
    for ph in v2_rows:
        people = _parse_json_list(ph.people_names_json)
        combined.append(
            (
                _ensure_utc(ph.created_at),
                {
                    "id": ph.id,
                    "title": ph.title,
                    "caption": ph.caption or ph.description,
                    "item_type": ph.item_type or "photo",
                    "source_table": "family_photos",
                    "storage_path": ph.storage_path,
                    "restored_storage_path": ph.restored_storage_path,
                    "event_date": ph.event_date,
                    "year": ph.year or (ph.event_date.year if ph.event_date else None),
                    "location": ph.location or ph.city,
                    "member_name": people[0] if people else None,
                    "people_names": people,
                    "is_favorite": bool(ph.is_favorite),
                    "created_at": _ensure_utc(ph.created_at),
                },
            )
        )

    for gi in legacy_rows:
        people = _parse_json_list(gi.people_json)
        member_name = member_map.get(gi.family_member_id) if gi.family_member_id else None
        if not member_name and people:
            member_name = people[0]
        combined.append(
            (
                _ensure_utc(gi.created_at),
                {
                    "id": gi.id,
                    "title": gi.title,
                    "caption": gi.caption,
                    "item_type": gi.item_type or "photo",
                    "source_table": "gallery_items",
                    "storage_path": gi.storage_path,
                    "restored_storage_path": gi.restored_storage_path,
                    "event_date": gi.photo_date,
                    "year": gi.year or (gi.photo_date.year if gi.photo_date else None),
                    "location": gi.location,
                    "member_name": member_name,
                    "people_names": people,
                    "is_favorite": bool(gi.is_favorite),
                    "created_at": _ensure_utc(gi.created_at),
                },
            )
        )

    combined.sort(key=lambda pair: pair[0], reverse=True)
    page_rows = [row for _, row in combined[offset : offset + limit]]

    items: List[DashboardPhotoItem] = []
    for row in page_rows:
        image_url = await _safe_signed_url(row["storage_path"])
        restored_url = await _safe_signed_url(row["restored_storage_path"])
        items.append(
            DashboardPhotoItem(
                id=row["id"],
                title=row["title"],
                caption=row["caption"],
                item_type=row["item_type"],
                source_table=row["source_table"],
                image_url=image_url,
                restored_image_url=restored_url,
                event_date=row["event_date"],
                year=row["year"],
                location=row["location"],
                member_name=row["member_name"],
                people_names=row["people_names"],
                is_favorite=row["is_favorite"],
                created_at=row["created_at"],
            )
        )

    return PaginatedPhotosResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
        has_more=(offset + len(items)) < total,
    )


def get_upcoming_events(
    db: Session,
    family_id: str,
    limit: int = 8,
) -> List[DashboardUpcomingEventItem]:
    today = date.today()
    items: List[DashboardUpcomingEventItem] = []

    # 1. Family reminders (incomplete)
    reminders = (
        db.query(FamilyReminder)
        .filter(
            FamilyReminder.family_id == family_id,
            FamilyReminder.is_completed == False,  # noqa: E712
        )
        .all()
    )
    for rem in reminders:
        if not rem.reminder_date:
            continue
        target = (
            _next_annual_occurrence(rem.reminder_date, today)
            if rem.recurring_yearly
            else rem.reminder_date
        )
        days_away = (target - today).days
        if days_away < 0:
            continue
        items.append(
            DashboardUpcomingEventItem(
                id=f"rem-{rem.id}",
                title=rem.title,
                type=str(rem.reminder_type or "Reminder").title(),
                relation=rem.notes or target.isoformat(),
                event_date=target,
                date_label=_format_days_away(days_away),
                days_away=days_away,
                source="reminder",
                recurring_yearly=bool(rem.recurring_yearly),
                target_route="/connect",
            )
        )

    # 2. Family member birthdays
    members = (
        db.query(FamilyMember)
        .filter(
            FamilyMember.family_id == family_id,
            FamilyMember.birth_date.isnot(None),
            FamilyMember.death_date.is_(None),
        )
        .all()
    )
    for member in members:
        if not member.birth_date:
            continue
        target = _next_annual_occurrence(member.birth_date, today)
        days_away = (target - today).days
        items.append(
            DashboardUpcomingEventItem(
                id=f"bday-{member.id}",
                title=f"{member.name}'s Birthday",
                type="Birthday",
                relation=member.relation or "Family Member",
                event_date=target,
                date_label=_format_days_away(days_away),
                days_away=days_away,
                source="member_birthday",
                recurring_yearly=True,
                target_route="/members",
            )
        )

    # 3. Timeline events (upcoming dates + yearly recurring birthdays/anniversaries/festivals)
    events = (
        db.query(FamilyEvent)
        .filter(FamilyEvent.workspace_id == family_id)
        .all()
    )
    for ev in events:
        if not ev.event_date:
            continue
        cat_lower = str(ev.category or "").strip().lower()
        is_recurring = cat_lower in _RECURRING_EVENT_CATEGORIES
        target = _next_annual_occurrence(ev.event_date, today) if is_recurring else ev.event_date
        days_away = (target - today).days
        if days_away < 0:
            continue
        items.append(
            DashboardUpcomingEventItem(
                id=f"evt-{ev.id}",
                title=ev.title,
                type=ev.category or "Celebration",
                relation=ev.location or ev.city or target.isoformat(),
                event_date=target,
                date_label=_format_days_away(days_away),
                days_away=days_away,
                source="family_event",
                recurring_yearly=is_recurring,
                target_route="/timeline",
            )
        )

    items.sort(key=lambda item: (item.days_away, item.title.lower()))
    return items[:limit]


def get_recent_activities(
    db: Session,
    family_id: str,
    limit: int = 10,
    offset: int = 0,
) -> PaginatedActivitiesResponse:
    fetch_cap = offset + limit

    mem_total = db.query(func.count(Memory.id)).filter(Memory.family_id == family_id).scalar() or 0
    ph_total = db.query(func.count(FamilyPhoto.id)).filter(FamilyPhoto.workspace_id == family_id).scalar() or 0
    gi_total = db.query(func.count(GalleryItem.id)).filter(GalleryItem.family_id == family_id).scalar() or 0
    mb_total = db.query(func.count(FamilyMember.id)).filter(FamilyMember.family_id == family_id).scalar() or 0
    ev_total = db.query(func.count(FamilyEvent.id)).filter(FamilyEvent.workspace_id == family_id).scalar() or 0
    total = int(mem_total) + int(ph_total) + int(gi_total) + int(mb_total) + int(ev_total)

    memories = (
        db.query(Memory)
        .filter(Memory.family_id == family_id)
        .order_by(Memory.created_at.desc())
        .limit(fetch_cap)
        .all()
    )
    photos = (
        db.query(FamilyPhoto)
        .filter(FamilyPhoto.workspace_id == family_id)
        .order_by(FamilyPhoto.created_at.desc())
        .limit(fetch_cap)
        .all()
    )
    legacy_photos = (
        db.query(GalleryItem)
        .filter(GalleryItem.family_id == family_id)
        .order_by(GalleryItem.created_at.desc())
        .limit(fetch_cap)
        .all()
    )
    members = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == family_id)
        .order_by(FamilyMember.created_at.desc())
        .limit(fetch_cap)
        .all()
    )
    events = (
        db.query(FamilyEvent)
        .filter(FamilyEvent.workspace_id == family_id)
        .order_by(FamilyEvent.created_at.desc())
        .limit(fetch_cap)
        .all()
    )

    member_names: Dict[str, str] = {}
    mem_member_ids = {m.family_member_id for m in memories if m.family_member_id}
    if mem_member_ids:
        for mid, name in (
            db.query(FamilyMember.id, FamilyMember.name)
            .filter(FamilyMember.family_id == family_id, FamilyMember.id.in_(mem_member_ids))
            .all()
        ):
            member_names[mid] = name

    feed: List[DashboardActivityItem] = []

    for m in memories:
        ts = _ensure_utc(m.created_at)
        actor = member_names.get(m.family_member_id) if m.family_member_id else "Family"
        feed.append(
            DashboardActivityItem(
                id=f"act-mem-{m.id}",
                actor=actor,
                action=f'recorded the memory "{m.title}"',
                title=m.title,
                type="memory",
                entity_id=m.id,
                target_route=f"/memories/{m.id}",
                occurred_at=ts,
                time_ago=_format_time_ago(ts),
            )
        )

    for ph in photos:
        ts = _ensure_utc(ph.created_at)
        people = _parse_json_list(ph.people_names_json)
        actor = people[0] if people else "Family"
        feed.append(
            DashboardActivityItem(
                id=f"act-ph-{ph.id}",
                actor=actor,
                action=f'uploaded "{ph.title}" to the photo gallery',
                title=ph.title,
                type="photo",
                entity_id=ph.id,
                target_route="/gallery",
                occurred_at=ts,
                time_ago=_format_time_ago(ts),
            )
        )

    for gi in legacy_photos:
        ts = _ensure_utc(gi.created_at)
        feed.append(
            DashboardActivityItem(
                id=f"act-gi-{gi.id}",
                actor="Family",
                action=f'uploaded "{gi.title}" to the photo gallery',
                title=gi.title,
                type="photo",
                entity_id=gi.id,
                target_route="/gallery",
                occurred_at=ts,
                time_ago=_format_time_ago(ts),
            )
        )

    for mb in members:
        ts = _ensure_utc(mb.created_at)
        feed.append(
            DashboardActivityItem(
                id=f"act-mb-{mb.id}",
                actor=mb.name,
                action=f"joined the Family Tree ({mb.relation})",
                title=mb.name,
                type="member",
                entity_id=mb.id,
                target_route="/members",
                occurred_at=ts,
                time_ago=_format_time_ago(ts),
            )
        )

    for ev in events:
        ts = _ensure_utc(ev.created_at)
        feed.append(
            DashboardActivityItem(
                id=f"act-ev-{ev.id}",
                actor="Family",
                action=f'added the {ev.category.lower()} event "{ev.title}"',
                title=ev.title,
                type="event",
                entity_id=ev.id,
                target_route="/timeline",
                occurred_at=ts,
                time_ago=_format_time_ago(ts),
            )
        )

    feed.sort(key=lambda item: item.occurred_at, reverse=True)
    page_items = feed[offset : offset + limit]

    return PaginatedActivitiesResponse(
        items=page_items,
        total=total,
        limit=limit,
        offset=offset,
        has_more=(offset + len(page_items)) < total,
    )


async def generate_dashboard_highlights(
    db: Session,
    user_id: str,
    family_id: str,
    language_code: str = "en-IN",
) -> DashboardHighlightsResponse:
    summary = get_dashboard_summary(db, family_id)
    counts = {
        "family_members": summary.total_family_members,
        "memories": summary.total_memories,
        "photos": summary.total_photos,
        "events": summary.total_events,
        "generations": summary.total_generations,
    }

    if (
        summary.total_family_members == 0
        and summary.total_memories == 0
        and summary.total_photos == 0
        and summary.total_events == 0
    ):
        return DashboardHighlightsResponse(
            summary="Your family archive has no saved records yet. Add a family member, record a memory, upload a photo, or create an event to generate grounded highlights.",
            highlights=[],
            model=None,
            based_on_counts=counts,
            has_records=False,
            generated_at=_utcnow(),
        )

    recent_memories = (
        db.query(Memory)
        .filter(Memory.family_id == family_id)
        .order_by(Memory.created_at.desc())
        .limit(8)
        .all()
    )
    recent_events = (
        db.query(FamilyEvent)
        .filter(FamilyEvent.workspace_id == family_id)
        .order_by(FamilyEvent.event_date.desc())
        .limit(8)
        .all()
    )
    recent_members = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == family_id)
        .order_by(FamilyMember.created_at.desc())
        .limit(8)
        .all()
    )

    context_lines = [
        f"Family Space: {summary.family_name}",
        f"Totals: {summary.total_family_members} members, {summary.total_generations} generations, "
        f"{summary.total_memories} saved memories, {summary.total_photos} photos, {summary.total_events} timeline events.",
    ]
    if recent_memories:
        context_lines.append("Recent Memories:")
        for m in recent_memories:
            snippet = (m.generated_story or m.description or "").strip()[:140]
            context_lines.append(f"- {m.title} ({m.category}, {m.memory_date}): {snippet}")
    if recent_events:
        context_lines.append("Recent Timeline Events:")
        for e in recent_events:
            context_lines.append(f"- {e.title} ({e.category}, {e.event_date}, {e.city or e.location or 'unspecified'})")
    if recent_members:
        context_lines.append("Family Members:")
        for mb in recent_members:
            context_lines.append(f"- {mb.name} ({mb.relation})")

    system_prompt = (
        "You are a warm, factual family archivist for 'Yaadon Ka Safar'. "
        "Summarize ONLY the provided family workspace facts into a brief welcome highlight and 2 to 4 concise bullet insights. "
        "STRICT RULES:\n"
        "1. NEVER invent names, dates, events, relationships, or numbers not present in the context.\n"
        "2. Respond in the requested language code (e.g. en-IN = English, hi-IN = Hindi in Devanagari).\n"
        '3. Return STRICT JSON only: {"summary": "...", "highlights": ["...", "..."]}'
    )
    user_prompt = f"Language code: {language_code}\n\nVerified Workspace Context:\n" + "\n".join(context_lines)

    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.2,
        max_tokens=450,
        service_key="sarvam_105b",
        db=db,
        user_id=user_id,
        family_id=family_id,
    )

    parsed = _parse_json_object(result["content"])
    summary_text = str(parsed.get("summary") or result["content"]).strip()
    raw_highlights = parsed.get("highlights")
    highlights = (
        [str(h).strip() for h in raw_highlights if str(h).strip()][:4]
        if isinstance(raw_highlights, list)
        else []
    )

    return DashboardHighlightsResponse(
        summary=summary_text,
        highlights=highlights,
        model=result.get("model"),
        based_on_counts=counts,
        has_records=True,
        generated_at=_utcnow(),
    )


async def classify_and_route_request(
    db: Session,
    user_id: str,
    family_id: str,
    query: str,
) -> DashboardRouteResponse:
    cleaned = query.strip()
    if len(cleaned) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a short request to route.",
        )

    questions = {
        "destination": {
            "type": "choice",
            "instructions": "Choose the single best destination page in a family memory app for the user's request.",
            "criteria": {
                "record_memory": "User wants to record audio, dictate, upload audio, or write a new family story/memory.",
                "photo_gallery": "User wants to upload, browse, restore, or organize family photos, albums, or scanned documents.",
                "family_tree": "User wants to add family members, view parents/grandparents/cousins, or edit relationships.",
                "family_timeline": "User wants to view or add chronological events, birthdays, weddings, anniversaries, or milestones.",
                "ask_history": "User is asking a question about their family history, stories, ancestors, or past memories.",
                "memory_library": "User wants to browse, search, filter, or listen to previously saved memories.",
                "settings": "User wants account settings, language preferences, consent controls, or Cowork export schema.",
            },
        }
    }

    payload = await sarvam_prism.evaluate_decisions(
        state=cleaned,
        questions=questions,
        db=db,
        user_id=user_id,
        family_id=family_id,
    )

    settings = get_settings()
    choice_key = "ask_history"
    confidence: Optional[float] = None

    answers = payload.get("answers") if isinstance(payload, dict) else None
    dest_answer = None
    if isinstance(answers, dict):
        dest_answer = answers.get("destination")
    elif isinstance(payload, dict):
        dest_answer = payload.get("destination")

    if isinstance(dest_answer, dict):
        raw_choice = dest_answer.get("choice") or dest_answer.get("value") or dest_answer.get("answer")
        if isinstance(raw_choice, str) and raw_choice in _ROUTE_META:
            choice_key = raw_choice
        raw_conf = dest_answer.get("confidence") or dest_answer.get("probability")
        if isinstance(raw_conf, (int, float)):
            confidence = round(float(raw_conf), 3)
    elif isinstance(dest_answer, str) and dest_answer in _ROUTE_META:
        choice_key = dest_answer

    route, feature_label = _ROUTE_META[choice_key]
    return DashboardRouteResponse(
        query=cleaned,
        route=route,
        feature_label=feature_label,
        reason=f"Routed to {feature_label} based on your request.",
        model=settings.SARVAM_PRISM_MODEL,
        confidence=confidence,
    )
