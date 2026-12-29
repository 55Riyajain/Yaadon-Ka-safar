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


class FamilyPhoto(Base):
    """Uploaded family photograph or scanned heirloom document stored in Supabase Storage."""

    __tablename__ = "family_photos"
    __table_args__ = (
        CheckConstraint("item_type IN ('photo', 'document')", name="ck_family_photos_item_type"),
        CheckConstraint("file_size >= 0", name="ck_family_photos_file_size"),
        CheckConstraint(
            "year IS NULL OR (year >= 1850 AND year <= 2100)",
            name="ck_family_photos_year_range",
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
    description = Column(Text, nullable=True)
    caption = Column(Text, nullable=True)
    item_type = Column(String(24), nullable=False, default="photo")  # photo | document
    category = Column(String(80), nullable=True, index=True)
    generation = Column(String(60), nullable=True, index=True)
    life_chapter = Column(String(60), nullable=True)
    event_name = Column(String(120), nullable=True)
    event_date = Column(Date, nullable=True, index=True)
    year = Column(Integer, nullable=True, index=True)
    location = Column(String(160), nullable=True)
    city = Column(String(120), nullable=True, index=True)
    tags_json = Column(Text, nullable=False, default="[]")
    people_names_json = Column(Text, nullable=False, default="[]")

    # Supabase Storage object paths
    storage_bucket = Column(String(100), nullable=False, default="family-memories")
    storage_path = Column(String(500), nullable=False)
    restored_storage_path = Column(String(500), nullable=True)
    original_filename = Column(String(255), nullable=True)
    mime_type = Column(String(80), nullable=True)
    file_size = Column(Integer, nullable=False, default=0)
    file_hash = Column(String(64), nullable=True, index=True)

    # Sarvam AI enriched text (kept alongside original media)
    extracted_text = Column(Text, nullable=True)
    translated_text = Column(Text, nullable=True)
    translated_language = Column(String(24), nullable=True)
    voice_description = Column(Text, nullable=True)

    # Flags & Future Time Capsule
    is_favorite = Column(Boolean, nullable=False, default=False, index=True)
    is_capsule = Column(Boolean, nullable=False, default=False)
    unlock_date = Column(Date, nullable=True)
    dedicated_to = Column(String(140), nullable=True)
    capsule_message = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    album_links = relationship(
        "AlbumPhoto",
        back_populates="photo",
        cascade="all, delete-orphan",
    )
    member_links = relationship(
        "PhotoFamilyMember",
        back_populates="photo",
        cascade="all, delete-orphan",
    )
    stories = relationship(
        "PhotoStory",
        back_populates="photo",
        cascade="all, delete-orphan",
        order_by="PhotoStory.created_at.desc()",
    )


class PhotoAlbum(Base):
    """Named family photo album scoped to a workspace (family space)."""

    __tablename__ = "photo_albums"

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
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String(60), nullable=True)
    cover_photo_id = Column(
        String(36),
        ForeignKey("family_photos.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    photo_links = relationship(
        "AlbumPhoto",
        back_populates="album",
        cascade="all, delete-orphan",
    )


class AlbumPhoto(Base):
    """Many-to-many association linking photos to albums."""

    __tablename__ = "album_photos"
    __table_args__ = (
        UniqueConstraint("album_id", "photo_id", name="uq_album_photos_pair"),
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
    album_id = Column(
        String(36),
        ForeignKey("photo_albums.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    photo_id = Column(
        String(36),
        ForeignKey("family_photos.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    added_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    album = relationship("PhotoAlbum", back_populates="photo_links")
    photo = relationship("FamilyPhoto", back_populates="album_links")


class PhotoFamilyMember(Base):
    """Manual user-tagged link between a photograph and a family tree member."""

    __tablename__ = "photo_family_members"
    __table_args__ = (
        UniqueConstraint("photo_id", "family_member_id", name="uq_photo_family_member_pair"),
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
    photo_id = Column(
        String(36),
        ForeignKey("family_photos.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    family_member_id = Column(
        String(36),
        ForeignKey("family_members.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    note = Column(String(200), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    photo = relationship("FamilyPhoto", back_populates="member_links")


class PhotoStory(Base):
    """Written story behind a photograph, optionally linked to a recorded family memory."""

    __tablename__ = "photo_stories"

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
    photo_id = Column(
        String(36),
        ForeignKey("family_photos.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    memory_id = Column(
        String(36),
        ForeignKey("memories.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    title = Column(String(180), nullable=True)
    story_text = Column(Text, nullable=False)
    language = Column(String(24), nullable=False, default="en-IN")
    translated_text = Column(Text, nullable=True)
    translated_language = Column(String(24), nullable=True)
    source = Column(String(32), nullable=False, default="manual")  # manual | sarvam_105b | doc_ai | linked_memory
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    photo = relationship("FamilyPhoto", back_populates="stories")
