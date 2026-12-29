from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class MemoryUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)
    family_member_id: Optional[str] = None
    language: Optional[str] = Field(default=None, max_length=16)
    category: Optional[str] = Field(default=None, max_length=60)
    location: Optional[str] = Field(default=None, max_length=150)
    memory_date: Optional[date] = None
    transcript: Optional[str] = None
    generated_story: Optional[str] = None
    duration_sec: Optional[int] = Field(default=None, ge=0)
    is_favorite: Optional[bool] = None
    has_recording_consent: Optional[bool] = None
    voice_cloning_consent: Optional[bool] = None


class NarrateRequest(BaseModel):
    language_code: Optional[str] = Field(default=None, max_length=16)
    speaker: Optional[str] = Field(default=None, max_length=80)
    use_story: bool = True


class StoryGenerateRequest(BaseModel):
    language_code: Optional[str] = Field(default=None, max_length=16)


class MemoryTranslateRequest(BaseModel):
    target_language_code: str = Field(..., min_length=2, max_length=16)
    source_language_code: Optional[str] = Field(default=None, max_length=16)
    model: str = Field(default="mayura:v1", max_length=40)
    use_story: bool = True


class AudioUploadResponse(BaseModel):
    storage_path: str
    audio_url: str
    mime_type: str
    size_bytes: int
    filename: str


class StandaloneTranscribeResponse(BaseModel):
    transcript: str
    language_code: str
    model: str


class StandaloneStoryRequest(BaseModel):
    transcript: str = Field(..., min_length=5, max_length=15000)
    title: Optional[str] = Field(default="Untitled family memory", max_length=200)
    member_name: Optional[str] = Field(default=None, max_length=120)
    language_code: str = Field(default="hi-IN", max_length=16)


class StandaloneStoryResponse(BaseModel):
    story_text: str
    content: str
    model: str
    language_code: str


class MemoryArtifactResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    memory_id: str
    artifact_type: str
    language_code: Optional[str] = None
    content_text: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None
    media_url: Optional[str] = None
    source_service: str
    source_model: Optional[str] = None
    created_at: datetime


class MemoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    family_id: str
    family_member_id: Optional[str] = None
    family_member_name: Optional[str] = None
    family_member_relation: Optional[str] = None
    recorded_by_user_id: Optional[str] = None

    title: str
    description: Optional[str] = None
    language: str
    category: str
    location: Optional[str] = None
    memory_date: date

    original_audio_url: Optional[str] = None
    narrated_audio_url: Optional[str] = None
    transcript: Optional[str] = None
    generated_story: Optional[str] = None
    duration_sec: int
    is_favorite: bool

    ai_category: Optional[str] = None
    ai_tags: List[str] = Field(default_factory=list)
    sensitivity_level: Optional[str] = None
    requires_review: bool = False
    has_recording_consent: bool = False
    voice_cloning_consent: bool = False

    created_at: datetime
    updated_at: datetime


class TimelineGroup(BaseModel):
    year: int
    memories: List[MemoryResponse]


class TimelineResponse(BaseModel):
    total: int
    order: str
    groups: List[TimelineGroup]
