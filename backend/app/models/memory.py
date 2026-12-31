import uuid
from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Memory(Base):
    __tablename__ = "memories"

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
        index=True,
    )
    recorded_by_user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    language = Column(String(16), nullable=False, default="hi-IN")
    category = Column(String(60), nullable=False, default="Family")
    location = Column(String(150), nullable=True)
    memory_date = Column(Date, nullable=False, default=date.today, index=True)

    original_audio_path = Column(String(500), nullable=True)
    original_audio_url = Column(Text, nullable=True)
    narrated_audio_path = Column(String(500), nullable=True)
    narrated_audio_url = Column(Text, nullable=True)

    transcript = Column(Text, nullable=True)
    generated_story = Column(Text, nullable=True)
    duration_sec = Column(Integer, nullable=False, default=0)
    is_favorite = Column(Boolean, nullable=False, default=False)

    # Sarvam Prism classification, moderation & consent flags
    ai_category = Column(String(60), nullable=True)
    ai_tags = Column(Text, nullable=True)  # JSON array of strings
    sensitivity_level = Column(String(32), nullable=True)  # normal | sensitive | review
    requires_review = Column(Boolean, nullable=False, default=False)
    has_recording_consent = Column(Boolean, nullable=False, default=False)
    voice_cloning_consent = Column(Boolean, nullable=False, default=False)

    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    family = relationship("Family", back_populates="memories")
    family_member = relationship("FamilyMember", back_populates="memories")
    artifacts = relationship(
        "MemoryArtifact",
        back_populates="memory",
        cascade="all, delete-orphan",
    )
