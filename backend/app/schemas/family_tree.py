from datetime import date, datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


TreeRelationshipType = Literal["parent", "child", "spouse", "sibling", "grandparent", "grandchild"]


def _safe_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if cleaned.lower().startswith(("http://", "https://", "/")):
        return cleaned
    raise ValueError("URL must start with http://, https://, or /")


class MemberCreateV2(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    relation: str = Field(default="Family Member", min_length=2, max_length=80)
    generation: Optional[str] = Field(default=None, max_length=60)
    generation_level: Optional[int] = Field(default=None, ge=1, le=50)
    role: Optional[str] = Field(default="Contributor", max_length=40)
    gender: Optional[str] = Field(default=None, max_length=32)
    birth_year: Optional[int] = Field(default=None, ge=1700, le=2100)
    birth_date: Optional[date] = None
    death_date: Optional[date] = None
    city: Optional[str] = Field(default=None, max_length=120)
    location: Optional[str] = Field(default=None, max_length=150)
    language: Optional[str] = Field(default=None, max_length=40)
    phone: Optional[str] = Field(default=None, max_length=40)
    email: Optional[str] = Field(default=None, max_length=160)
    bio: Optional[str] = Field(default=None, max_length=4000)
    photo_url: Optional[str] = Field(default=None, max_length=500)
    related_member_id: Optional[str] = Field(default=None, max_length=36)
    relationship_type: Optional[TreeRelationshipType] = None

    _check_photo = field_validator("photo_url")(_safe_url)


class MemberUpdateV2(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    relation: Optional[str] = Field(default=None, min_length=2, max_length=80)
    generation: Optional[str] = Field(default=None, max_length=60)
    generation_level: Optional[int] = Field(default=None, ge=1, le=50)
    role: Optional[str] = Field(default=None, max_length=40)
    gender: Optional[str] = Field(default=None, max_length=32)
    birth_year: Optional[int] = Field(default=None, ge=1700, le=2100)
    birth_date: Optional[date] = None
    death_date: Optional[date] = None
    city: Optional[str] = Field(default=None, max_length=120)
    location: Optional[str] = Field(default=None, max_length=150)
    language: Optional[str] = Field(default=None, max_length=40)
    phone: Optional[str] = Field(default=None, max_length=40)
    email: Optional[str] = Field(default=None, max_length=160)
    bio: Optional[str] = Field(default=None, max_length=4000)
    photo_url: Optional[str] = Field(default=None, max_length=500)

    _check_photo = field_validator("photo_url")(_safe_url)


class MemberBiographyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    family_member_id: str
    biography_text: str
    language: str = "en-IN"
    translated_text: Optional[str] = None
    translated_language: Optional[str] = None
    source: str = "manual"
    updated_at: datetime


class MemberResponseV2(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workspace_id: str
    user_id: Optional[str] = None
    name: str
    relation: str
    generation: Optional[str] = None
    generation_level: int = 1
    role: Optional[str] = None
    gender: Optional[str] = None
    birth_year: Optional[int] = None
    birth_date: Optional[date] = None
    death_date: Optional[date] = None
    city: Optional[str] = None
    location: Optional[str] = None
    language: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    bio: Optional[str] = None
    photo_url: Optional[str] = None
    memory_count: int = 0
    photo_count: int = 0
    latest_biography: Optional[MemberBiographyResponse] = None
    created_at: datetime
    updated_at: datetime


class RelationshipCreateV2(BaseModel):
    from_member_id: str = Field(..., min_length=1, max_length=36)
    to_member_id: str = Field(..., min_length=1, max_length=36)
    relationship_type: TreeRelationshipType
    notes: Optional[str] = Field(default=None, max_length=240)


class RelationshipUpdateV2(BaseModel):
    relationship_type: Optional[TreeRelationshipType] = None
    notes: Optional[str] = Field(default=None, max_length=240)


class RelationshipResponseV2(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workspace_id: str
    user_id: Optional[str] = None
    from_member_id: str
    to_member_id: str
    relationship_type: str
    notes: Optional[str] = None
    derived: bool = False
    created_at: Optional[datetime] = None


class GenerationGroupResponse(BaseModel):
    level: int
    label: str
    hint: str
    member_count: int
    members: List[MemberResponseV2] = Field(default_factory=list)


class FamilyTreeOverviewResponse(BaseModel):
    total_members: int = 0
    total_generations: int = 0
    grandparents_count: int = 0
    parents_count: int = 0
    children_grandchildren_count: int = 0


class DerivedCousinEdge(BaseModel):
    member_a_id: str
    member_b_id: str
    via_parent_a_id: str
    via_parent_b_id: str
    label: str = "Cousin"


class FamilyTreeV2Response(BaseModel):
    workspace_id: str
    overview: FamilyTreeOverviewResponse
    members: List[MemberResponseV2] = Field(default_factory=list)
    relationships: List[RelationshipResponseV2] = Field(default_factory=list)
    derived_cousins: List[DerivedCousinEdge] = Field(default_factory=list)
    generations: List[GenerationGroupResponse] = Field(default_factory=list)


class GenerateBioRequest(BaseModel):
    language_code: str = Field(default="en-IN", max_length=16)
    save: bool = True


class ExplainRelationshipRequest(BaseModel):
    member_a_id: str = Field(..., min_length=1, max_length=36)
    member_b_id: str = Field(..., min_length=1, max_length=36)
    language_code: str = Field(default="en-IN", max_length=16)


class FamilyTreeAskRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=600)
    language_code: str = Field(default="en-IN", max_length=16)


class MemberEventSummary(BaseModel):
    title: str
    date: Optional[str] = None
    type: str
