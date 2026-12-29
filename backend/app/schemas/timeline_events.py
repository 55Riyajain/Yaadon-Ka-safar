from datetime import date, datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


TimelineCategory = Literal[
    "Birthday",
    "Wedding",
    "Anniversary",
    "Family Trip",
    "Festival",
    "Graduation",
    "Family Reunion",
    "Life Milestone",
    "Other",
]


class EventMemberSummary(BaseModel):
    family_member_id: str
    name: str
    relation: Optional[str] = None
    generation: Optional[str] = None
    photo_url: Optional[str] = None


class EventPhotoResponse(BaseModel):
    id: str
    event_id: str
    photo_id: Optional[str] = None
    media_url: Optional[str] = None
    caption: Optional[str] = None
    mime_type: Optional[str] = None
    file_size: int = 0
    created_at: datetime


class EventMemorySummary(BaseModel):
    memory_id: str
    title: str
    memory_date: Optional[str] = None
    member_name: Optional[str] = None
    language: Optional[str] = None
    summary: Optional[str] = None


class FamilyEventCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=180)
    category: TimelineCategory = "Life Milestone"
    event_date: date
    location: Optional[str] = Field(default=None, max_length=160)
    city: Optional[str] = Field(default=None, max_length=120)
    generation: Optional[str] = Field(default=None, max_length=64)
    description: Optional[str] = Field(default=None, max_length=5000)
    is_milestone: bool = True
    source: Literal["manual", "doc_ai", "sarvam_105b"] = "manual"
    family_member_ids: List[str] = Field(default_factory=list)
    memory_ids: List[str] = Field(default_factory=list)
    photo_ids: List[str] = Field(default_factory=list)


class FamilyEventUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=180)
    category: Optional[TimelineCategory] = None
    event_date: Optional[date] = None
    location: Optional[str] = Field(default=None, max_length=160)
    city: Optional[str] = Field(default=None, max_length=120)
    generation: Optional[str] = Field(default=None, max_length=64)
    description: Optional[str] = Field(default=None, max_length=5000)
    ai_story: Optional[str] = Field(default=None, max_length=6000)
    ai_summary: Optional[str] = Field(default=None, max_length=1500)
    translated_description: Optional[str] = Field(default=None, max_length=6000)
    translated_language: Optional[str] = Field(default=None, max_length=24)
    is_milestone: Optional[bool] = None
    family_member_ids: Optional[List[str]] = None
    memory_ids: Optional[List[str]] = None


class FamilyEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workspace_id: str
    user_id: Optional[str] = None
    title: str
    category: str
    event_date: date
    year: int
    location: Optional[str] = None
    city: Optional[str] = None
    generation: Optional[str] = None
    description: Optional[str] = None
    ai_story: Optional[str] = None
    ai_summary: Optional[str] = None
    translated_description: Optional[str] = None
    translated_language: Optional[str] = None
    is_milestone: bool = True
    source: str = "manual"
    family_members: List[EventMemberSummary] = Field(default_factory=list)
    photos: List[EventPhotoResponse] = Field(default_factory=list)
    memories: List[EventMemorySummary] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class TimelineOverviewStats(BaseModel):
    total_events: int = 0
    total_milestones: int = 0
    years_covered: int = 0
    earliest_year: Optional[int] = None
    latest_year: Optional[int] = None
    recent_events_count: int = 0


class PaginatedTimelineEventsResponse(BaseModel):
    items: List[FamilyEventResponse] = Field(default_factory=list)
    total: int = 0
    page: int = 1
    page_size: int = 20
    total_pages: int = 1
    order: str = "asc"
    overview: TimelineOverviewStats = Field(default_factory=TimelineOverviewStats)


class TimelineYearCount(BaseModel):
    year: int
    count: int


class TimelineCategoryCount(BaseModel):
    category: str
    count: int


class AttachEventMemoryRequest(BaseModel):
    memory_id: str = Field(..., min_length=1, max_length=36)
    note: Optional[str] = Field(default=None, max_length=240)


class EventStoryGenerateRequest(BaseModel):
    language_code: str = Field(default="en-IN", max_length=16)
    save: bool = True


class EventClassifyRequest(BaseModel):
    title: Optional[str] = Field(default="", max_length=180)
    description: str = Field(..., min_length=3, max_length=3000)


class SummarizeMilestonesRequest(BaseModel):
    event_ids: List[str] = Field(default_factory=list)
    language_code: str = Field(default="en-IN", max_length=16)
    generation: Optional[str] = Field(default=None, max_length=64)
