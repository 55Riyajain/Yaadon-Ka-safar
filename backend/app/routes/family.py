from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.family import Family, FamilyMember
from app.models.memory import Memory
from app.models.user import User
from app.schemas.family import (
    FamilyCreate,
    FamilyMemberCreate,
    FamilyMemberResponse,
    FamilyMemberUpdate,
    FamilyResponse,
    FamilyUpdate,
)
from app.utils.dependencies import get_current_user, verify_family_access

router = APIRouter(prefix="/api/families", tags=["Family Management"])


def _build_family_response(family: Family, db: Session) -> FamilyResponse:
    counts = dict(
        db.query(Memory.family_member_id, func.count(Memory.id))
        .filter(Memory.family_id == family.id)
        .group_by(Memory.family_member_id)
        .all()
    )
    total_memories = db.query(func.count(Memory.id)).filter(Memory.family_id == family.id).scalar() or 0

    member_items = []
    for member in sorted(family.members, key=lambda m: m.created_at):
        item = FamilyMemberResponse.model_validate(member)
        item.memory_count = counts.get(member.id, 0)
        member_items.append(item)

    return FamilyResponse(
        id=family.id,
        name=family.name,
        description=family.description,
        origin_city=family.origin_city,
        created_by=family.created_by,
        created_at=family.created_at,
        total_memories=total_memories,
        members=member_items,
    )


@router.post("", response_model=FamilyResponse, status_code=status.HTTP_201_CREATED)
def create_family_space(
    payload: FamilyCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    family = Family(
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        origin_city=payload.origin_city.strip() if payload.origin_city else None,
        created_by=current_user.id,
    )
    db.add(family)
    db.flush()

    current_user.family_id = family.id
    db.commit()
    db.refresh(family)

    return _build_family_response(family, db)


@router.get("/me", response_model=FamilyResponse)
def get_my_family(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.family_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="You have not created a family space yet.",
        )
    family = verify_family_access(current_user.family_id, current_user, db)
    return _build_family_response(family, db)


@router.put("/{family_id}", response_model=FamilyResponse)
def update_family_space(
    family_id: str,
    payload: FamilyUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    family = verify_family_access(family_id, current_user, db)
    if payload.name is not None:
        family.name = payload.name.strip()
    if payload.description is not None:
        family.description = payload.description.strip() or None
    if payload.origin_city is not None:
        family.origin_city = payload.origin_city.strip() or None

    db.commit()
    db.refresh(family)
    return _build_family_response(family, db)


@router.get("/{family_id}/members", response_model=List[FamilyMemberResponse])
def list_family_members(
    family_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    family = verify_family_access(family_id, current_user, db)
    return _build_family_response(family, db).members


@router.post(
    "/{family_id}/members",
    response_model=FamilyMemberResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_family_member(
    family_id: str,
    payload: FamilyMemberCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    family = verify_family_access(family_id, current_user, db)
    member = FamilyMember(
        family_id=family.id,
        name=payload.name.strip(),
        relation=payload.relation.strip(),
        birth_year=payload.birth_year,
        bio=payload.bio.strip() if payload.bio else None,
        photo_url=payload.photo_url.strip() if payload.photo_url else None,
    )
    db.add(member)
    db.commit()
    db.refresh(member)

    response = FamilyMemberResponse.model_validate(member)
    response.memory_count = 0
    return response


@router.put("/{family_id}/members/{member_id}", response_model=FamilyMemberResponse)
def edit_family_member(
    family_id: str,
    member_id: str,
    payload: FamilyMemberUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    family = verify_family_access(family_id, current_user, db)
    member = (
        db.query(FamilyMember)
        .filter(FamilyMember.id == member_id, FamilyMember.family_id == family.id)
        .first()
    )
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family member not found.",
        )

    if payload.name is not None:
        member.name = payload.name.strip()
    if payload.relation is not None:
        member.relation = payload.relation.strip()
    if payload.birth_year is not None:
        member.birth_year = payload.birth_year
    if payload.bio is not None:
        member.bio = payload.bio.strip() or None
    if payload.photo_url is not None:
        member.photo_url = payload.photo_url.strip() or None

    db.commit()
    db.refresh(member)

    response = FamilyMemberResponse.model_validate(member)
    response.memory_count = (
        db.query(func.count(Memory.id)).filter(Memory.family_member_id == member.id).scalar() or 0
    )
    return response


@router.delete("/{family_id}/members/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_family_member(
    family_id: str,
    member_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    family = verify_family_access(family_id, current_user, db)
    member = (
        db.query(FamilyMember)
        .filter(FamilyMember.id == member_id, FamilyMember.family_id == family.id)
        .first()
    )
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family member not found.",
        )

    db.delete(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
