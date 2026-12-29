from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class AISourceItem(BaseModel):
    id: Optional[str] = None
    source_type: str  # memory | transcript | summary | photo | member | relationship | event | document
    source_id: str
    title: str
    excerpt: str = ""
    relevance_score: float = 0.0
    event_year: Optional[int] = None
    language_code: Optional[str] = None
    photo_url: Optional[str] = None
    member_name: Optional[str] = None
    link_path: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class AIChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    conversation_id: Optional[str] = Field(default=None, max_length=36)
    language_code: str = Field(default="en-IN", max_length=24)
    family_member_id: Optional[str] = Field(default=None, max_length=36)
    max_sources: int = Field(default=8, ge=1, le=20)
    translate_answer_to: Optional[str] = Field(default=None, max_length=24)


class AIMessageItem(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    language_code: str = "en-IN"
    translated_content: Optional[str] = None
    translated_language: Optional[str] = None
    intent: Optional[str] = None
    grounded: bool = False
    model_name: Optional[str] = None
    sources: List[AISourceItem] = Field(default_factory=list)
    related_memories: List[AISourceItem] = Field(default_factory=list)
    related_photos: List[AISourceItem] = Field(default_factory=list)
    related_members: List[AISourceItem] = Field(default_factory=list)
    related_events: List[AISourceItem] = Field(default_factory=list)
    created_at: datetime


class AIChatResponse(BaseModel):
    conversation_id: str
    conversation_title: str
    user_message: AIMessageItem
    assistant_message: AIMessageItem
    answer: str
    grounded: bool
    intent: str
    model: str
    indexed_records: int = 0
    sources: List[AISourceItem] = Field(default_factory=list)
    related_memories: List[AISourceItem] = Field(default_factory=list)
    related_photos: List[AISourceItem] = Field(default_factory=list)
    related_members: List[AISourceItem] = Field(default_factory=list)
    related_events: List[AISourceItem] = Field(default_factory=list)


class AIVoiceQuestionResponse(BaseModel):
    transcript: str
    language_code: str
    model: str


class AIVoiceResponseRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    language_code: str = Field(default="en-IN", max_length=24)
    speaker: Optional[str] = Field(default=None, max_length=80)


class AIConversationSummary(BaseModel):
    id: str
    title: str
    language_code: str
    family_member_id: Optional[str] = None
    message_count: int
    last_message_preview: str = ""
    created_at: datetime
    updated_at: datetime


class AIConversationDetail(BaseModel):
    id: str
    title: str
    language_code: str
    family_member_id: Optional[str] = None
    message_count: int
    created_at: datetime
    updated_at: datetime
    messages: List[AIMessageItem] = Field(default_factory=list)


class SuggestedQuestionsResponse(BaseModel):
    questions: List[str]
    workspace_stats: Dict[str, int] = Field(default_factory=dict)


class FamilyHistorySearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    source_types: Optional[List[str]] = None
    year: Optional[int] = Field(default=None, ge=1700, le=2100)
    family_member_id: Optional[str] = Field(default=None, max_length=36)
    limit: int = Field(default=12, ge=1, le=30)


class FamilyHistorySearchResponse(BaseModel):
    query: str
    total_results: int
    indexed_records: int
    results: List[AISourceItem] = Field(default_factory=list)
    grouped: Dict[str, List[AISourceItem]] = Field(default_factory=dict)
