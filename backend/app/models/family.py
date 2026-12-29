import uuid
from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Family(Base):
    __tablename__ = "families"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    origin_city = Column(String(120), nullable=True)
    created_by = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    users = relationship("User", back_populates="family", foreign_keys="User.family_id")
    members = relationship(
        "FamilyMember",
        back_populates="family",
        cascade="all, delete-orphan",
    )
    relationships = relationship(
        "FamilyRelationship",
        back_populates="family",
        cascade="all, delete-orphan",
    )
    reminders = relationship(
        "FamilyReminder",
        back_populates="family",
        cascade="all, delete-orphan",
    )
    memory_books = relationship(
        "MemoryBook",
        back_populates="family",
        cascade="all, delete-orphan",
    )
    memories = relationship(
        "Memory",
        back_populates="family",
        cascade="all, delete-orphan",
    )


class FamilyMember(Base):
    __tablename__ = "family_members"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    family_id = Column(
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
    relation = Column(String(80), nullable=False)
    generation = Column(String(60), nullable=True)
    generation_level = Column(Integer, nullable=True)  # Optional numeric override (1..N, unrestricted)
    role = Column(String(40), nullable=True, default="Contributor")
    gender = Column(String(32), nullable=True)
    birth_year = Column(Integer, nullable=True)
    birth_date = Column(Date, nullable=True)
    death_date = Column(Date, nullable=True)
    city = Column(String(120), nullable=True)
    location = Column(String(150), nullable=True)
    language = Column(String(40), nullable=True)
    phone = Column(String(40), nullable=True)
    email = Column(String(160), nullable=True)
    bio = Column(Text, nullable=True)
    photo_url = Column(String(500), nullable=True)
    photo_storage_path = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    family = relationship("Family", back_populates="members")
    memories = relationship("Memory", back_populates="family_member")
    member_photos = relationship(
        "FamilyMemberPhoto",
        back_populates="member",
        cascade="all, delete-orphan",
    )
    biographies = relationship(
        "FamilyMemberBiography",
        back_populates="member",
        cascade="all, delete-orphan",
        order_by="FamilyMemberBiography.updated_at.desc()",
    )


class FamilyRelationship(Base):
    """Directed or symmetric edge connecting two members within the same family."""

    __tablename__ = "family_relationships"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    family_id = Column(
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
    from_member_id = Column(
        String(36),
        ForeignKey("family_members.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    to_member_id = Column(
        String(36),
        ForeignKey("family_members.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # Allowed: parent | child | spouse | sibling | grandparent | grandchild
    relationship_type = Column(String(24), nullable=False)
    notes = Column(String(240), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    family = relationship("Family", back_populates="relationships")


class FamilyMemberPhoto(Base):
    """Profile portraits and linked photo metadata for a family member."""

    __tablename__ = "family_member_photos"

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
    family_member_id = Column(
        String(36),
        ForeignKey("family_members.id", ondelete="CASCADE"),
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
    is_primary = Column(Boolean, nullable=False, default=True)
    caption = Column(String(200), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    member = relationship("FamilyMember", back_populates="member_photos")


class FamilyMemberBiography(Base):
    """Verified biographies and translations for a family member."""

    __tablename__ = "family_member_biographies"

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
    family_member_id = Column(
        String(36),
        ForeignKey("family_members.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    biography_text = Column(Text, nullable=False)
    language = Column(String(24), nullable=False, default="en-IN")
    translated_text = Column(Text, nullable=True)
    translated_language = Column(String(24), nullable=True)
    source = Column(String(32), nullable=False, default="manual")  # manual | sarvam_105b
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    member = relationship("FamilyMember", back_populates="biographies")


class FamilyReminder(Base):
    """Call Family More reminders: birthdays, anniversaries, calls, reunions, updates."""

    __tablename__ = "family_reminders"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    family_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    family_member_id = Column(
        String(36),
        ForeignKey("family_members.id", ondelete="SET NULL"),
        nullable=True,
    )
    title = Column(String(160), nullable=False)
    reminder_type = Column(String(32), nullable=False, default="call")  # birthday | anniversary | call | reunion | update
    reminder_date = Column(Date, nullable=False, default=date.today, index=True)
    recurring_yearly = Column(Boolean, nullable=False, default=False)
    notes = Column(Text, nullable=True)
    is_completed = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    family = relationship("Family", back_populates="reminders")


class MemoryBook(Base):
    """Curated Digital Family Memory Book collection of stories and photographs."""

    __tablename__ = "memory_books"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    family_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_by_user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    title = Column(String(180), nullable=False)
    subtitle = Column(String(240), nullable=True)
    cover_note = Column(Text, nullable=True)
    memory_ids_json = Column(Text, nullable=False, default="[]")
    photo_ids_json = Column(Text, nullable=False, default="[]")
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    family = relationship("Family", back_populates="memory_books")
