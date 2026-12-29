import json
from datetime import date
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import extract, func
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.family import FamilyMember, FamilyReminder, MemoryBook
from app.models.memory import Memory
from app.models.user import User
from app.routes.memories import serialize_memory
from app.schemas.family import (
    FamilyReminderCreate,
    FamilyReminderResponse,
    FamilyReminderUpdate,
    MemoryBookCreate,
    MemoryBookResponse,
    MemoryBookUpdate,
)
from app.utils.dependencies import get_current_user, require_user_family

router = APIRouter(prefix="/api", tags=["Heritage & Call Family More"])


def _serialize_book(book: MemoryBook) -> MemoryBookResponse:
    try:
        memory_ids = json.loads(book.memory_ids_json or "[]")
        if not isinstance(memory_ids, list):
            memory_ids = []
    except json.JSONDecodeError:
        memory_ids = []
    try:
        photo_ids = json.loads(book.photo_ids_json or "[]")
        if not isinstance(photo_ids, list):
            photo_ids = []
    except json.JSONDecodeError:
        photo_ids = []
    return MemoryBookResponse(
        id=book.id,
        family_id=book.family_id,
        title=book.title,
        subtitle=book.subtitle,
        cover_note=book.cover_note,
        memory_ids=[str(x) for x in memory_ids if str(x).strip()],
        photo_ids=[str(x) for x in photo_ids if str(x).strip()],
        created_at=book.created_at,
        updated_at=book.updated_at,
    )


# ─── Call Family More Reminders ─────────────────────────────────────────────

@router.get("/reminders", response_model=List[FamilyReminderResponse])
def list_reminders(
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(FamilyReminder)
        .filter(FamilyReminder.family_id == family_id)
        .order_by(FamilyReminder.is_completed.asc(), FamilyReminder.reminder_date.asc())
        .all()
    )
    return [FamilyReminderResponse.model_validate(r) for r in rows]


@router.post("/reminders", response_model=FamilyReminderResponse, status_code=status.HTTP_201_CREATED)
def create_reminder(
    payload: FamilyReminderCreate,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    if payload.family_member_id:
        member = (
            db.query(FamilyMember)
            .filter(
                FamilyMember.id == payload.family_member_id,
                FamilyMember.family_id == family_id,
            )
            .first()
        )
        if not member:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Referenced family member not found in your family space.",
            )

    reminder = FamilyReminder(
        family_id=family_id,
        family_member_id=payload.family_member_id,
        title=payload.title.strip(),
        reminder_type=payload.reminder_type,
        reminder_date=payload.reminder_date,
        recurring_yearly=payload.recurring_yearly,
        notes=payload.notes.strip() if payload.notes else None,
        is_completed=False,
    )
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return FamilyReminderResponse.model_validate(reminder)


@router.put("/reminders/{reminder_id}", response_model=FamilyReminderResponse)
def update_reminder(
    reminder_id: str,
    payload: FamilyReminderUpdate,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    reminder = (
        db.query(FamilyReminder)
        .filter(FamilyReminder.id == reminder_id, FamilyReminder.family_id == family_id)
        .first()
    )
    if not reminder:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found.")

    if payload.family_member_id is not None:
        if payload.family_member_id:
            member = (
                db.query(FamilyMember)
                .filter(
                    FamilyMember.id == payload.family_member_id,
                    FamilyMember.family_id == family_id,
                )
                .first()
            )
            if not member:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Referenced family member not found in your family space.",
                )
            reminder.family_member_id = member.id
        else:
            reminder.family_member_id = None
    if payload.title is not None:
        reminder.title = payload.title.strip()
    if payload.reminder_type is not None:
        reminder.reminder_type = payload.reminder_type
    if payload.reminder_date is not None:
        reminder.reminder_date = payload.reminder_date
    if payload.recurring_yearly is not None:
        reminder.recurring_yearly = payload.recurring_yearly
    if payload.notes is not None:
        reminder.notes = payload.notes.strip() or None
    if payload.is_completed is not None:
        reminder.is_completed = payload.is_completed

    db.commit()
    db.refresh(reminder)
    return FamilyReminderResponse.model_validate(reminder)


@router.delete("/reminders/{reminder_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_reminder(
    reminder_id: str,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    reminder = (
        db.query(FamilyReminder)
        .filter(FamilyReminder.id == reminder_id, FamilyReminder.family_id == family_id)
        .first()
    )
    if not reminder:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found.")
    db.delete(reminder)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ─── Digital Family Memory Books ────────────────────────────────────────────

@router.get("/memory-books", response_model=List[MemoryBookResponse])
def list_memory_books(
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(MemoryBook)
        .filter(MemoryBook.family_id == family_id)
        .order_by(MemoryBook.updated_at.desc())
        .all()
    )
    return [_serialize_book(b) for b in rows]


@router.post("/memory-books", response_model=MemoryBookResponse, status_code=status.HTTP_201_CREATED)
def create_memory_book(
    payload: MemoryBookCreate,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    book = MemoryBook(
        family_id=family_id,
        created_by_user_id=current_user.id,
        title=payload.title.strip(),
        subtitle=payload.subtitle.strip() if payload.subtitle else None,
        cover_note=payload.cover_note.strip() if payload.cover_note else None,
        memory_ids_json=json.dumps([str(x) for x in payload.memory_ids]),
        photo_ids_json=json.dumps([str(x) for x in payload.photo_ids]),
    )
    db.add(book)
    db.commit()
    db.refresh(book)
    return _serialize_book(book)


@router.put("/memory-books/{book_id}", response_model=MemoryBookResponse)
def update_memory_book(
    book_id: str,
    payload: MemoryBookUpdate,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    book = (
        db.query(MemoryBook)
        .filter(MemoryBook.id == book_id, MemoryBook.family_id == family_id)
        .first()
    )
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory book not found.")

    if payload.title is not None:
        book.title = payload.title.strip()
    if payload.subtitle is not None:
        book.subtitle = payload.subtitle.strip() or None
    if payload.cover_note is not None:
        book.cover_note = payload.cover_note.strip() or None
    if payload.memory_ids is not None:
        book.memory_ids_json = json.dumps([str(x) for x in payload.memory_ids])
    if payload.photo_ids is not None:
        book.photo_ids_json = json.dumps([str(x) for x in payload.photo_ids])

    db.commit()
    db.refresh(book)
    return _serialize_book(book)


@router.delete("/memory-books/{book_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_memory_book(
    book_id: str,
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    book = (
        db.query(MemoryBook)
        .filter(MemoryBook.id == book_id, MemoryBook.family_id == family_id)
        .first()
    )
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory book not found.")
    db.delete(book)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ─── On This Day ────────────────────────────────────────────────────────────

@router.get("/heritage/on-this-day")
async def get_on_this_day(
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    today = date.today()
    matches = (
        db.query(Memory)
        .options(joinedload(Memory.family_member))
        .filter(
            Memory.family_id == family_id,
            extract("month", Memory.memory_date) == today.month,
            extract("day", Memory.memory_date) == today.day,
            extract("year", Memory.memory_date) < today.year,
        )
        .order_by(Memory.memory_date.desc())
        .all()
    )
    total_members = (
        db.query(func.count(FamilyMember.id))
        .filter(FamilyMember.family_id == family_id)
        .scalar()
        or 0
    )
    return {
        "date": today.isoformat(),
        "total_members": total_members,
        "memories": [await serialize_memory(m) for m in matches],
    }
