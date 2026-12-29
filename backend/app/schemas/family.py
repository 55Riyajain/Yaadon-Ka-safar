from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


RelationshipType = Literal["parent", "child", "spouse", "sibling"]
ReminderType = Literal["birthday", "anniversary", "call", "reunion", "update"]


def _validate_safe_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    lower = cleaned.lower()
    if lower.startswith(("http://", "https://", "/")):
        return cleaned
    raise ValueError("URL must start with http://, https://, or /")


class FamilyCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    description: Optional[str] = Field(default=None, max_length=1000)
    origin_city: Optional[str] = Field(default=None, max_length=120)


class FamilyUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    description: Optional[str] = Field(default=None, max_length=1000)
    origin_city: Optional[str] = Field(default=None, max_length=120)


class FamilyMemberCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    relation: str = Field(..., min_length=2, max_length=80)
    generation: Optional[str] = Field(default=None, max_length=60)
    role: Optional[str] = Field(default="Contributor", max_length=40)
    birth_year: Optional[int] = Field(default=None, ge=1850, le=2026)
    birth_date: Optional[date] = None
    location: Optional[str] = Field(default=None, max_length=150)
    language: Optional[str] = Field(default=None, max_length=40)
    phone: Optional[str] = Field(default=None, max_length=40)
    email: Optional[str] = Field(default=None, max_length=160)
    bio: Optional[str] = Field(default=None, max_length=1000)
    photo_url: Optional[str] = Field(default=None, max_length=500)

    _check_photo = field_validator("photo_url")(_validate_safe_url)


class FamilyMemberUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    relation: Optional[str] = Field(default=None, min_length=2, max_length=80)
    generation: Optional[str] = Field(default=None, max_length=60)
    role: Optional[str] = Field(default=None, max_length=40)
    birth_year: Optional[int] = Field(default=None, ge=1850, le=2026)
    birth_date: Optional[date] = None
    location: Optional[str] = Field(default=None, max_length=150)
    language: Optional[str] = Field(default=None, max_length=40)
    phone: Optional[str] = Field(default=None, max_length=40)
    email: Optional[str] = Field(default=None, max_length=160)
    bio: Optional[str] = Field(default=None, max_length=1000)
    photo_url: Optional[str] = Field(default=None, max_length=500)

    _check_photo = field_validator("photo_url")(_validate_safe_url)


class FamilyMemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    family_id: str
    name: str
    relation: str
    generation: Optional[str] = None
    role: Optional[str] = None
    birth_year: Optional[int] = None
    birth_date: Optional[date] = None
    location: Optional[str] = None
    language: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    bio: Optional[str] = None
    photo_url: Optional[str] = None
    memory_count: int = 0
    created_at: datetime


class FamilyRelationshipCreate(BaseModel):
    from_member_id: str = Field(..., min_length=1, max_length=36)
    to_member_id: str = Field(..., min_length=1, max_length=36)
    relationship_type: RelationshipType


class FamilyRelationshipResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    family_id: str
    from_member_id: str
    to_member_id: str
    relationship_type: str
    created_at: datetime


class FamilyTreeResponse(BaseModel):
    family_id: str
    family_name: str
    members: List[FamilyMemberResponse] = []
    relationships: List[FamilyRelationshipResponse] = []


class FamilyReminderCreate(BaseModel):
    family_member_id: Optional[str] = Field(default=None, max_length=36)
    title: str = Field(..., min_length=2, max_length=160)
    reminder_type: ReminderType = "call"
    reminder_date: date
    recurring_yearly: bool = False
    notes: Optional[str] = Field(default=None, max_length=1000)


class FamilyReminderUpdate(BaseModel):
    family_member_id: Optional[str] = Field(default=None, max_length=36)
    title: Optional[str] = Field(default=None, min_length=2, max_length=160)
    reminder_type: Optional[ReminderType] = None
    reminder_date: Optional[date] = None
    recurring_yearly: Optional[bool] = None
    notes: Optional[str] = Field(default=None, max_length=1000)
    is_completed: Optional[bool] = None


class FamilyReminderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    family_id: str
    family_member_id: Optional[str] = None
    title: str
    reminder_type: str
    reminder_date: date
    recurring_yearly: bool
    notes: Optional[str] = None
    is_completed: bool
    created_at: datetime


class MemoryBookCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=180)
    subtitle: Optional[str] = Field(default=None, max_length=240)
    cover_note: Optional[str] = Field(default=None, max_length=2000)
    memory_ids: List[str] = Field(default_factory=list, max_length=100)
    photo_ids: List[str] = Field(default_factory=list, max_length=100)


class MemoryBookUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=180)
    subtitle: Optional[str] = Field(default=None, max_length=240)
    cover_note: Optional[str] = Field(default=None, max_length=2000)
    memory_ids: Optional[List[str]] = Field(default=None, max_length=100)
    photo_ids: Optional[List[str]] = Field(default=None, max_length=100)


class MemoryBookResponse(BaseModel):
    id: str
    family_id: str
    title: str
    subtitle: Optional[str] = None
    cover_note: Optional[str] = None
    memory_ids: List[str] = []
    photo_ids: List[str] = []
    created_at: datetime
    updated_at: datetime


class FamilyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: Optional[str] = None
    origin_city: Optional[str] = None
    created_by: Optional[str] = None
    created_at: datetime
    total_memories: int = 0
    members: List[FamilyMemberResponse] = []
