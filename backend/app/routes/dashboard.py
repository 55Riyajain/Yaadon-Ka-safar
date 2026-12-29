from typing import List

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.dashboard import (
    DashboardHighlightsRequest,
    DashboardHighlightsResponse,
    DashboardRouteRequest,
    DashboardRouteResponse,
    DashboardSummaryResponse,
    DashboardUpcomingEventItem,
    PaginatedActivitiesResponse,
    PaginatedMemoriesResponse,
    PaginatedPhotosResponse,
)
from app.services import dashboard_service
from app.utils.dependencies import get_current_user, require_user_family

router = APIRouter(prefix="/api/dashboard", tags=["Family Dashboard"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def get_summary(
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    return dashboard_service.get_dashboard_summary(db, family_id)


@router.get("/recent-memories", response_model=PaginatedMemoriesResponse)
def get_recent_memories(
    limit: int = Query(default=6, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    return dashboard_service.get_recent_memories(db, family_id, limit=limit, offset=offset)


@router.get("/recent-photos", response_model=PaginatedPhotosResponse)
async def get_recent_photos(
    limit: int = Query(default=8, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    return await dashboard_service.get_recent_photos(db, family_id, limit=limit, offset=offset)


@router.get("/upcoming-events", response_model=List[DashboardUpcomingEventItem])
def get_upcoming_events(
    limit: int = Query(default=8, ge=1, le=30),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    return dashboard_service.get_upcoming_events(db, family_id, limit=limit)


@router.get("/recent-activities", response_model=PaginatedActivitiesResponse)
def get_recent_activities(
    limit: int = Query(default=10, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    return dashboard_service.get_recent_activities(db, family_id, limit=limit, offset=offset)


@router.post("/highlights", response_model=DashboardHighlightsResponse)
async def generate_highlights(
    payload: DashboardHighlightsRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """On-demand Sarvam 105B highlight summary built strictly from saved workspace records."""
    return await dashboard_service.generate_dashboard_highlights(
        db=db,
        user_id=current_user.id,
        family_id=family_id,
        language_code=payload.language_code,
    )


@router.post("/route-request", response_model=DashboardRouteResponse)
async def route_dashboard_request(
    payload: DashboardRouteRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """On-demand Sarvam Prism classification to route natural-language requests to the right feature."""
    return await dashboard_service.classify_and_route_request(
        db=db,
        user_id=current_user.id,
        family_id=family_id,
        query=payload.query,
    )
