from datetime import date, datetime
from typing import List, Optional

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


class NarrateRequest(BaseModel):
    language_code: Optional[str] = Field(default=None, max_length=16)
    speaker: Optional[str] = Field(default=None, max_length=80)
    use_story: bool = True


class StoryGenerateRequest(BaseModel):
    language_code: Optional[str] = Field(default=None, max_length=16)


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
    created_at: datetime
    updated_at: datetime


class TimelineGroup(BaseModel):
    year: int
    memories: List[MemoryResponse]


class TimelineResponse(BaseModel):
    total: int
    order: str
    groups: List[TimelineGroup]
