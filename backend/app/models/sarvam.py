import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class MemoryArtifact(Base):
    """Stores AI-generated or derived outputs separately from original uploaded media."""

    __tablename__ = "memory_artifacts"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    family_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    memory_id = Column(
        String(36),
        ForeignKey("memories.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_by_user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    # transcript | story | translation | narration | document_ocr | prism_classification | voice_clone | dubbing
    artifact_type = Column(String(40), nullable=False, index=True)
    language_code = Column(String(16), nullable=True)
    content_text = Column(Text, nullable=True)
    metadata_json = Column(Text, nullable=True)

    storage_path = Column(String(500), nullable=True)
    media_url = Column(Text, nullable=True)

    source_service = Column(String(60), nullable=False)
    source_model = Column(String(100), nullable=True)

    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    memory = relationship("Memory", back_populates="artifacts")


class ConsentRecord(Base):
    """Tracks explicit family-member consent for voice cloning and sensitive recordings."""

    __tablename__ = "consent_records"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    family_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    memory_id = Column(
        String(36),
        ForeignKey("memories.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    granted_by_user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    # voice_cloning | sensitive_recording | ai_processing | dubbing
    consent_type = Column(String(40), nullable=False, index=True)
    subject_name = Column(String(150), nullable=False)
    granted = Column(Boolean, nullable=False, default=False)
    consent_note = Column(Text, nullable=True)

    granted_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)


class SarvamUsageLog(Base):
    """Non-sensitive API usage and latency log for Sarvam integrations."""

    __tablename__ = "sarvam_usage_logs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    family_id = Column(
        String(36),
        ForeignKey("families.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    memory_id = Column(
        String(36),
        ForeignKey("memories.id", ondelete="SET NULL"),
        nullable=True,
    )

    service = Column(String(60), nullable=False, index=True)
    model = Column(String(100), nullable=True)
    operation = Column(String(120), nullable=False)
    status_code = Column(Integer, nullable=True)
    latency_ms = Column(Integer, nullable=True)
    input_chars = Column(Integer, nullable=True)
    success = Column(Boolean, nullable=False, default=False)
    error_summary = Column(String(280), nullable=True)

    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
