import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Float,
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


KNOWLEDGE_SOURCE_TYPES = (
    "memory",
    "transcript",
    "summary",
    "photo",
    "member",
    "relationship",
    "event",
    "document",
)


class AIConversation(Base):
    """Saved conversation thread for Feature 06: Ask Family History AI."""

    __tablename__ = "ai_conversations"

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
    family_member_id = Column(
        String(36),
        ForeignKey("family_members.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    title = Column(String(180), nullable=False, default="New Family History Chat")
    language_code = Column(String(24), nullable=False, default="en-IN")
    message_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False, index=True)

    messages = relationship(
        "AIMessage",
        back_populates="conversation",
        cascade="all, delete-orphan",
        order_by="AIMessage.created_at.asc()",
    )


class AIMessage(Base):
    """Individual user question or AI-generated grounded response inside a conversation."""

    __tablename__ = "ai_messages"
    __table_args__ = (
        CheckConstraint("role IN ('user', 'assistant')", name="ck_ai_messages_role"),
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
    conversation_id = Column(
        String(36),
        ForeignKey("ai_conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role = Column(String(20), nullable=False)
    content = Column(Text, nullable=False)
    language_code = Column(String(24), nullable=False, default="en-IN")
    translated_content = Column(Text, nullable=True)
    translated_language = Column(String(24), nullable=True)
    intent = Column(String(64), nullable=True)
    grounded = Column(Boolean, nullable=False, default=False)
    model_name = Column(String(80), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)

    conversation = relationship("AIConversation", back_populates="messages")
    sources = relationship(
        "AIAnswerSource",
        back_populates="message",
        cascade="all, delete-orphan",
        order_by="AIAnswerSource.relevance_score.desc()",
    )


class FamilyKnowledgeBase(Base):
    """Indexed, cleaned family knowledge records synchronized from all 8 workspace sources."""

    __tablename__ = "family_knowledge_base"
    __table_args__ = (
        UniqueConstraint(
            "workspace_id",
            "source_type",
            "source_id",
            name="uq_family_kb_workspace_source",
        ),
        CheckConstraint(
            "source_type IN ('memory', 'transcript', 'summary', 'photo', 'member', 'relationship', 'event', 'document')",
            name="ck_family_kb_source_type",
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
    )
    source_type = Column(String(32), nullable=False, index=True)
    source_id = Column(String(80), nullable=False, index=True)
    title = Column(String(240), nullable=False)
    content = Column(Text, nullable=False)
    metadata_json = Column(Text, nullable=False, default="{}")
    event_year = Column(Integer, nullable=True, index=True)
    language_code = Column(String(24), nullable=True)
    content_hash = Column(String(64), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    embedding = relationship(
        "FamilyEmbedding",
        back_populates="knowledge_item",
        uselist=False,
        cascade="all, delete-orphan",
    )


class FamilyEmbedding(Base):
    """Normalized dense vector embedding for semantic cosine similarity over family knowledge."""

    __tablename__ = "family_embeddings"
    __table_args__ = (
        UniqueConstraint("knowledge_id", name="uq_family_embeddings_knowledge"),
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
    knowledge_id = Column(
        String(36),
        ForeignKey("family_knowledge_base.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    embedding_model = Column(String(80), nullable=False, default="multilingual-ngram-v1")
    dimensions = Column(Integer, nullable=False, default=256)
    vector_json = Column(Text, nullable=False)  # L2-normalized JSON float array for DB portability
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    knowledge_item = relationship("FamilyKnowledgeBase", back_populates="embedding")


class AIAnswerSource(Base):
    """Attribution links connecting each assistant answer to retrieved family records."""

    __tablename__ = "ai_answer_sources"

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
    message_id = Column(
        String(36),
        ForeignKey("ai_messages.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    knowledge_id = Column(
        String(36),
        ForeignKey("family_knowledge_base.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    source_type = Column(String(32), nullable=False, index=True)
    source_id = Column(String(80), nullable=False)
    title = Column(String(240), nullable=False)
    excerpt = Column(Text, nullable=True)
    relevance_score = Column(Float, nullable=False, default=0.0)
    metadata_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    message = relationship("AIMessage", back_populates="sources")
