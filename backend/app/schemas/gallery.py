from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class GalleryAlbumCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=500)


class GalleryAlbumResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    family_id: str
    name: str
    description: Optional[str] = None
    item_count: int = 0
    created_at: datetime


class GalleryItemUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=180)
    caption: Optional[str] = Field(default=None, max_length=2000)
    story: Optional[str] = Field(default=None, max_length=5000)
    album_id: Optional[str] = Field(default=None, max_length=36)
    family_member_id: Optional[str] = Field(default=None, max_length=36)
    linked_memory_id: Optional[str] = Field(default=None, max_length=36)
    generation: Optional[str] = Field(default=None, max_length=60)
    life_chapter: Optional[str] = Field(default=None, max_length=60)
    event_name: Optional[str] = Field(default=None, max_length=120)
    location: Optional[str] = Field(default=None, max_length=150)
    photo_date: Optional[date] = None
    year: Optional[int] = Field(default=None, ge=1850, le=2100)
    people: Optional[List[str]] = None
    extracted_text: Optional[str] = Field(default=None, max_length=20000)
    translated_text: Optional[str] = Field(default=None, max_length=20000)
    translated_language: Optional[str] = Field(default=None, max_length=24)
    voice_description: Optional[str] = Field(default=None, max_length=5000)
    is_favorite: Optional[bool] = None
    is_capsule: Optional[bool] = None
    unlock_date: Optional[date] = None
    dedicated_to: Optional[str] = Field(default=None, max_length=120)
    capsule_message: Optional[str] = Field(default=None, max_length=2000)


class GalleryItemResponse(BaseModel):
    id: str
    family_id: str
    album_id: Optional[str] = None
    family_member_id: Optional[str] = None
    linked_memory_id: Optional[str] = None
    title: str
    caption: Optional[str] = None
    story: Optional[str] = None
    item_type: Literal["photo", "document"] = "photo"
    generation: Optional[str] = None
    life_chapter: Optional[str] = None
    event_name: Optional[str] = None
    location: Optional[str] = None
    photo_date: Optional[date] = None
    year: Optional[int] = None
    people: List[str] = []
    media_url: Optional[str] = None
    restored_url: Optional[str] = None
    mime_type: Optional[str] = None
    file_size: int = 0
    file_hash: Optional[str] = None
    is_duplicate: bool = False
    extracted_text: Optional[str] = None
    translated_text: Optional[str] = None
    translated_language: Optional[str] = None
    voice_description: Optional[str] = None
    is_favorite: bool = False
    is_capsule: bool = False
    unlock_date: Optional[date] = None
    dedicated_to: Optional[str] = None
    capsule_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class PhotoStoryGenerateRequest(BaseModel):
    title: Optional[str] = Field(default="", max_length=180)
    notes: Optional[str] = Field(default="", max_length=4000)
    people: List[str] = Field(default_factory=list, max_length=20)
    event_name: Optional[str] = Field(default="", max_length=120)
    location: Optional[str] = Field(default="", max_length=150)
    photo_date: Optional[str] = Field(default="", max_length=32)
    generation: Optional[str] = Field(default="", max_length=60)
    extracted_text: Optional[str] = Field(default="", max_length=6000)
    language_code: str = Field(default="en-IN", max_length=16)


class GallerySearchRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=400)
    items: Optional[List[dict]] = None
