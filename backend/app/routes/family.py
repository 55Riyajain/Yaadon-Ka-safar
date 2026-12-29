from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.family import Family, FamilyMember, FamilyRelationship
from app.models.memory import Memory
from app.models.user import User
from app.schemas.family import (
    FamilyCreate,
    FamilyMemberCreate,
    FamilyMemberResponse,
    FamilyMemberUpdate,
    FamilyRelationshipCreate,
    FamilyRelationshipResponse,
    FamilyResponse,
    FamilyTreeResponse,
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
    birth_year = payload.birth_year or (payload.birth_date.year if payload.birth_date else None)
    member = FamilyMember(
        family_id=family.id,
        name=payload.name.strip(),
        relation=payload.relation.strip(),
        generation=payload.generation.strip() if payload.generation else None,
        role=payload.role.strip() if payload.role else "Contributor",
        birth_year=birth_year,
        birth_date=payload.birth_date,
        location=payload.location.strip() if payload.location else None,
        language=payload.language.strip() if payload.language else None,
        phone=payload.phone.strip() if payload.phone else None,
        email=payload.email.strip() if payload.email else None,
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
    if payload.generation is not None:
        member.generation = payload.generation.strip() or None
    if payload.role is not None:
        member.role = payload.role.strip() or None
    if payload.birth_year is not None:
        member.birth_year = payload.birth_year
    if payload.birth_date is not None:
        member.birth_date = payload.birth_date
        if payload.birth_year is None:
            member.birth_year = payload.birth_date.year
    if payload.location is not None:
        member.location = payload.location.strip() or None
    if payload.language is not None:
        member.language = payload.language.strip() or None
    if payload.phone is not None:
        member.phone = payload.phone.strip() or None
    if payload.email is not None:
        member.email = payload.email.strip() or None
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


# ─── Family Tree & Relationships ────────────────────────────────────────────

@router.get("/{family_id}/tree", response_model=FamilyTreeResponse)
def get_family_tree(
    family_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    family = verify_family_access(family_id, current_user, db)
    summary = _build_family_response(family, db)
    edges = (
        db.query(FamilyRelationship)
        .filter(FamilyRelationship.family_id == family.id)
        .order_by(FamilyRelationship.created_at.asc())
        .all()
    )
    return FamilyTreeResponse(
        family_id=family.id,
        family_name=family.name,
        members=summary.members,
        relationships=[FamilyRelationshipResponse.model_validate(e) for e in edges],
    )


@router.get("/{family_id}/relationships", response_model=List[FamilyRelationshipResponse])
def list_relationships(
    family_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    family = verify_family_access(family_id, current_user, db)
    edges = (
        db.query(FamilyRelationship)
        .filter(FamilyRelationship.family_id == family.id)
        .order_by(FamilyRelationship.created_at.asc())
        .all()
    )
    return [FamilyRelationshipResponse.model_validate(e) for e in edges]


@router.post(
    "/{family_id}/relationships",
    response_model=FamilyRelationshipResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_relationship(
    family_id: str,
    payload: FamilyRelationshipCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    family = verify_family_access(family_id, current_user, db)
    if payload.from_member_id == payload.to_member_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A family member cannot be linked to themselves.",
        )

    members = (
        db.query(FamilyMember.id)
        .filter(
            FamilyMember.family_id == family.id,
            FamilyMember.id.in_([payload.from_member_id, payload.to_member_id]),
        )
        .all()
    )
    if len(members) != 2:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Both family members must belong to this family space.",
        )

    existing = (
        db.query(FamilyRelationship)
        .filter(
            FamilyRelationship.family_id == family.id,
            FamilyRelationship.from_member_id == payload.from_member_id,
            FamilyRelationship.to_member_id == payload.to_member_id,
            FamilyRelationship.relationship_type == payload.relationship_type,
        )
        .first()
    )
    if existing:
        return FamilyRelationshipResponse.model_validate(existing)

    edge = FamilyRelationship(
        family_id=family.id,
        from_member_id=payload.from_member_id,
        to_member_id=payload.to_member_id,
        relationship_type=payload.relationship_type,
    )
    db.add(edge)
    db.commit()
    db.refresh(edge)
    return FamilyRelationshipResponse.model_validate(edge)


@router.delete(
    "/{family_id}/relationships/{relationship_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_relationship(
    family_id: str,
    relationship_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    family = verify_family_access(family_id, current_user, db)
    edge = (
        db.query(FamilyRelationship)
        .filter(
            FamilyRelationship.id == relationship_id,
            FamilyRelationship.family_id == family.id,
        )
        .first()
    )
    if not edge:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Relationship not found.",
        )
    db.delete(edge)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
