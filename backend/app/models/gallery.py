import uuid
from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class GalleryAlbum(Base):
    """Named family photo album scoped to a family space."""

    __tablename__ = "gallery_albums"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    family_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    items = relationship("GalleryItem", back_populates="album")


class GalleryItem(Base):
    """Uploaded family photograph or scanned document with heritage metadata."""

    __tablename__ = "gallery_items"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    family_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    uploaded_by_user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    album_id = Column(
        String(36),
        ForeignKey("gallery_albums.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    family_member_id = Column(
        String(36),
        ForeignKey("family_members.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    linked_memory_id = Column(
        String(36),
        ForeignKey("memories.id", ondelete="SET NULL"),
        nullable=True,
    )

    title = Column(String(180), nullable=False)
    caption = Column(Text, nullable=True)
    story = Column(Text, nullable=True)
    item_type = Column(String(24), nullable=False, default="photo")  # photo | document
    generation = Column(String(60), nullable=True)
    life_chapter = Column(String(60), nullable=True)
    event_name = Column(String(120), nullable=True)
    location = Column(String(150), nullable=True)
    photo_date = Column(Date, nullable=True, index=True)
    year = Column(Integer, nullable=True, index=True)
    people_json = Column(Text, nullable=False, default="[]")

    # Storage & integrity
    storage_path = Column(String(500), nullable=True)
    restored_storage_path = Column(String(500), nullable=True)
    mime_type = Column(String(80), nullable=True)
    file_size = Column(Integer, nullable=False, default=0)
    file_hash = Column(String(64), nullable=True, index=True)  # SHA-256 hex for duplicate detection

    # Document AI / Translation / Voice description
    extracted_text = Column(Text, nullable=True)
    translated_text = Column(Text, nullable=True)
    translated_language = Column(String(24), nullable=True)
    voice_description = Column(Text, nullable=True)

    # Time Capsule & Highlights
    is_favorite = Column(Boolean, nullable=False, default=False)
    is_capsule = Column(Boolean, nullable=False, default=False)
    unlock_date = Column(Date, nullable=True)
    dedicated_to = Column(String(120), nullable=True)
    capsule_message = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    album = relationship("GalleryAlbum", back_populates="items")
