from collections import defaultdict
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import extract
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.memory import Memory
from app.routes.memories import serialize_memory
from app.schemas.memory import TimelineGroup, TimelineResponse
from app.utils.dependencies import require_user_family

router = APIRouter(prefix="/api/timeline", tags=["Family Timeline"])


@router.get("", response_model=TimelineResponse)
async def get_family_timeline(
    member_id: Optional[str] = Query(default=None),
    year: Optional[int] = Query(default=None, ge=1850, le=2100),
    order: str = Query(default="asc", pattern="^(asc|desc)$"),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Memory)
        .options(joinedload(Memory.family_member))
        .filter(Memory.family_id == family_id)
    )

    if member_id:
        query = query.filter(Memory.family_member_id == member_id)
    if year:
        query = query.filter(extract("year", Memory.memory_date) == year)

    sort_col = Memory.memory_date.asc() if order == "asc" else Memory.memory_date.desc()
    memories = query.order_by(sort_col, Memory.created_at.asc()).all()

    grouped: dict[int, list] = defaultdict(list)
    for memory in memories:
        grouped[memory.memory_date.year].append(await serialize_memory(memory))

    years = sorted(grouped.keys(), reverse=(order == "desc"))
    groups = [TimelineGroup(year=y, memories=grouped[y]) for y in years]

    return TimelineResponse(total=len(memories), order=order, groups=groups)
