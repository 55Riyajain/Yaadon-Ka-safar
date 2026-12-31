import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


TIMELINE_EVENT_CATEGORIES = (
    "Birthday",
    "Wedding",
    "Anniversary",
    "Family Trip",
    "Festival",
    "Graduation",
    "Family Reunion",
    "Life Milestone",
    "Other",
)


class FamilyEvent(Base):
    """Chronological family event or life milestone scoped to a workspace."""

    __tablename__ = "family_events"
    __table_args__ = (
        CheckConstraint(
            "year >= 1700 AND year <= 2100",
            name="ck_family_events_year_range",
        ),
        CheckConstraint(
            "category IN ('Birthday', 'Wedding', 'Anniversary', 'Family Trip', "
            "'Festival', 'Graduation', 'Family Reunion', 'Life Milestone', 'Other')",
            name="ck_family_events_category",
        ),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    workspace_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    title = Column(String(180), nullable=False)
    category = Column(String(48), nullable=False, default="Life Milestone", index=True)
    event_date = Column(Date, nullable=False, index=True)
    year = Column(Integer, nullable=False, index=True)
    location = Column(String(160), nullable=True)
    city = Column(String(120), nullable=True, index=True)
    generation = Column(String(64), nullable=True, index=True)
    description = Column(Text, nullable=True)
    ai_story = Column(Text, nullable=True)
    ai_summary = Column(Text, nullable=True)
    translated_description = Column(Text, nullable=True)
    translated_language = Column(String(24), nullable=True)
    is_milestone = Column(Boolean, nullable=False, default=True)
    source = Column(String(32), nullable=False, default="manual")  # manual | doc_ai | sarvam_105b
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    member_links = relationship(
        "EventFamilyMember",
        back_populates="event",
        cascade="all, delete-orphan",
    )
    photos = relationship(
        "EventPhoto",
        back_populates="event",
        cascade="all, delete-orphan",
        order_by="EventPhoto.created_at.asc()",
    )
    memory_links = relationship(
        "EventMemory",
        back_populates="event",
        cascade="all, delete-orphan",
    )


class EventFamilyMember(Base):
    """Associates a family tree member with a timeline event."""

    __tablename__ = "event_family_members"
    __table_args__ = (
        UniqueConstraint("event_id", "family_member_id", name="uq_event_family_member_pair"),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    workspace_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    event_id = Column(
        String(36),
        ForeignKey("family_events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    family_member_id = Column(
        String(36),
        ForeignKey("family_members.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role_note = Column(String(120), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    event = relationship("FamilyEvent", back_populates="member_links")


class EventPhoto(Base):
    """Stores uploaded event photographs or references existing gallery photos."""

    __tablename__ = "event_photos"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    workspace_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    event_id = Column(
        String(36),
        ForeignKey("family_events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    photo_id = Column(
        String(36),
        ForeignKey("family_photos.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    storage_path = Column(String(500), nullable=True)
    photo_url = Column(String(500), nullable=True)
    caption = Column(String(240), nullable=True)
    mime_type = Column(String(80), nullable=True)
    file_size = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    event = relationship("FamilyEvent", back_populates="photos")


class EventMemory(Base):
    """Links an existing recorded family memory to a timeline event."""

    __tablename__ = "event_memories"
    __table_args__ = (
        UniqueConstraint("event_id", "memory_id", name="uq_event_memory_pair"),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    workspace_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    event_id = Column(
        String(36),
        ForeignKey("family_events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    memory_id = Column(
        String(36),
        ForeignKey("memories.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    note = Column(String(240), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    event = relationship("FamilyEvent", back_populates="memory_links")
