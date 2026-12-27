from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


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
    birth_year: Optional[int] = Field(default=None, ge=1850, le=2026)
    bio: Optional[str] = Field(default=None, max_length=1000)
    photo_url: Optional[str] = Field(default=None, max_length=500)


class FamilyMemberUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    relation: Optional[str] = Field(default=None, min_length=2, max_length=80)
    birth_year: Optional[int] = Field(default=None, ge=1850, le=2026)
    bio: Optional[str] = Field(default=None, max_length=1000)
    photo_url: Optional[str] = Field(default=None, max_length=500)


class FamilyMemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    family_id: str
    name: str
    relation: str
    birth_year: Optional[int] = None
    bio: Optional[str] = None
    photo_url: Optional[str] = None
    memory_count: int = 0
    created_at: datetime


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
