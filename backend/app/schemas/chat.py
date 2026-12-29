from datetime import date
from typing import List, Optional

from pydantic import BaseModel, Field


class ChatQuestionRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=600)
    family_member_id: Optional[str] = None
    max_sources: int = Field(default=5, ge=1, le=10)
    include_family_tree: bool = True


class ChatSource(BaseModel):
    memory_id: str
    title: str
    member_name: Optional[str] = None
    memory_date: date
    excerpt: str


class ChatAnswerResponse(BaseModel):
    question: str
    answer: str
    grounded: bool
    model: str
    sources: List[ChatSource] = []
