from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class DashboardSummaryResponse(BaseModel):
    family_id: str
    family_name: str
    total_family_members: int
    total_memories: int
    total_photos: int
    total_generations: int
    total_events: int
    total_relationships: int
    generated_at: datetime


class DashboardMemoryItem(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    ai_summary: Optional[str] = None
    category: Optional[str] = None
    language: Optional[str] = None
    location: Optional[str] = None
    memory_date: Optional[date] = None
    year: Optional[int] = None
    family_member_id: Optional[str] = None
    member_name: Optional[str] = None
    image_url: Optional[str] = None
    has_audio: bool = False
    is_favorite: bool = False
    duration_sec: int = 0
    created_at: datetime


class PaginatedMemoriesResponse(BaseModel):
    items: List[DashboardMemoryItem]
    total: int
    limit: int
    offset: int
    has_more: bool


class DashboardPhotoItem(BaseModel):
    id: str
    title: str
    caption: Optional[str] = None
    item_type: str = "photo"
    source_table: str = "family_photos"
    image_url: Optional[str] = None
    restored_image_url: Optional[str] = None
    event_date: Optional[date] = None
    year: Optional[int] = None
    location: Optional[str] = None
    member_name: Optional[str] = None
    people_names: List[str] = Field(default_factory=list)
    is_favorite: bool = False
    created_at: datetime


class PaginatedPhotosResponse(BaseModel):
    items: List[DashboardPhotoItem]
    total: int
    limit: int
    offset: int
    has_more: bool


class DashboardUpcomingEventItem(BaseModel):
    id: str
    title: str
    type: str
    relation: Optional[str] = None
    event_date: Optional[date] = None
    date_label: str
    days_away: int
    source: str  # reminder | member_birthday | family_event
    recurring_yearly: bool = False
    target_route: str = "/timeline"


class DashboardActivityItem(BaseModel):
    id: str
    actor: str
    action: str
    title: str
    type: str  # memory | photo | member | event
    entity_id: str
    target_route: str
    occurred_at: datetime
    time_ago: str


class PaginatedActivitiesResponse(BaseModel):
    items: List[DashboardActivityItem]
    total: int
    limit: int
    offset: int
    has_more: bool


class DashboardHighlightsRequest(BaseModel):
    language_code: str = Field(default="en-IN", max_length=24)


class DashboardHighlightsResponse(BaseModel):
    summary: str
    highlights: List[str] = Field(default_factory=list)
    model: Optional[str] = None
    based_on_counts: dict = Field(default_factory=dict)
    has_records: bool = False
    generated_at: datetime


class DashboardRouteRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=300)


class DashboardRouteResponse(BaseModel):
    query: str
    route: str
    feature_label: str
    reason: str
    model: Optional[str] = None
    confidence: Optional[float] = None
