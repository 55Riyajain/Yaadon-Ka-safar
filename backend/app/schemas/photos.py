from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class PhotoMemberTag(BaseModel):
    family_member_id: str
    name: str
    relation: Optional[str] = None


class PhotoAlbumSummary(BaseModel):
    id: str
    name: str
    category: Optional[str] = None


class PhotoStoryCreate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=180)
    story_text: str = Field(..., min_length=1, max_length=8000)
    memory_id: Optional[str] = Field(default=None, max_length=36)
    language: str = Field(default="en-IN", max_length=24)
    translated_text: Optional[str] = Field(default=None, max_length=8000)
    translated_language: Optional[str] = Field(default=None, max_length=24)
    source: Literal["manual", "sarvam_105b", "doc_ai", "linked_memory"] = "manual"


class PhotoStoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    photo_id: str
    workspace_id: str
    user_id: Optional[str] = None
    memory_id: Optional[str] = None
    memory_title: Optional[str] = None
    title: Optional[str] = None
    story_text: str
    language: str = "en-IN"
    translated_text: Optional[str] = None
    translated_language: Optional[str] = None
    source: str = "manual"
    created_at: datetime
    updated_at: datetime


class PhotoFavoriteRequest(BaseModel):
    is_favorite: Optional[bool] = None


class PhotoUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=180)
    description: Optional[str] = Field(default=None, max_length=4000)
    caption: Optional[str] = Field(default=None, max_length=2000)
    category: Optional[str] = Field(default=None, max_length=80)
    generation: Optional[str] = Field(default=None, max_length=60)
    life_chapter: Optional[str] = Field(default=None, max_length=60)
    event_name: Optional[str] = Field(default=None, max_length=120)
    event_date: Optional[date] = None
    year: Optional[int] = Field(default=None, ge=1850, le=2100)
    location: Optional[str] = Field(default=None, max_length=160)
    city: Optional[str] = Field(default=None, max_length=120)
    tags: Optional[List[str]] = Field(default=None, max_length=30)
    people_names: Optional[List[str]] = Field(default=None, max_length=30)
    family_member_ids: Optional[List[str]] = Field(default=None, max_length=30)
    album_ids: Optional[List[str]] = Field(default=None, max_length=30)
    linked_memory_id: Optional[str] = Field(default=None, max_length=36)
    story_text: Optional[str] = Field(default=None, max_length=8000)
    extracted_text: Optional[str] = Field(default=None, max_length=20000)
    translated_text: Optional[str] = Field(default=None, max_length=20000)
    translated_language: Optional[str] = Field(default=None, max_length=24)
    voice_description: Optional[str] = Field(default=None, max_length=5000)
    is_favorite: Optional[bool] = None
    is_capsule: Optional[bool] = None
    unlock_date: Optional[date] = None
    dedicated_to: Optional[str] = Field(default=None, max_length=140)
    capsule_message: Optional[str] = Field(default=None, max_length=2000)


class PhotoResponse(BaseModel):
    id: str
    workspace_id: str
    user_id: Optional[str] = None
    title: str
    description: Optional[str] = None
    caption: Optional[str] = None
    item_type: Literal["photo", "document"] = "photo"
    category: Optional[str] = None
    generation: Optional[str] = None
    life_chapter: Optional[str] = None
    event_name: Optional[str] = None
    event_date: Optional[date] = None
    year: Optional[int] = None
    location: Optional[str] = None
    city: Optional[str] = None
    tags: List[str] = Field(default_factory=list)
    people: List[str] = Field(default_factory=list)
    family_members: List[PhotoMemberTag] = Field(default_factory=list)
    albums: List[PhotoAlbumSummary] = Field(default_factory=list)
    stories: List[PhotoStoryResponse] = Field(default_factory=list)
    primary_story: Optional[str] = None
    linked_memory_id: Optional[str] = None
    linked_memory_title: Optional[str] = None
    storage_bucket: str
    storage_path: str
    media_url: Optional[str] = None
    restored_url: Optional[str] = None
    original_filename: Optional[str] = None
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


class PhotoUploadBatchResponse(BaseModel):
    uploaded: List[PhotoResponse]
    count: int


class AlbumCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=500)
    category: Optional[str] = Field(default=None, max_length=60)
    cover_photo_id: Optional[str] = Field(default=None, max_length=36)


class AlbumUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=500)
    category: Optional[str] = Field(default=None, max_length=60)
    cover_photo_id: Optional[str] = Field(default=None, max_length=36)


class AlbumAddPhotosRequest(BaseModel):
    photo_ids: List[str] = Field(..., min_length=1, max_length=100)


class AlbumResponse(BaseModel):
    id: str
    workspace_id: str
    user_id: Optional[str] = None
    name: str
    description: Optional[str] = None
    category: Optional[str] = None
    cover_photo_id: Optional[str] = None
    cover_url: Optional[str] = None
    photo_count: int = 0
    photo_ids: List[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
