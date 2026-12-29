from collections import deque
from datetime import datetime, timezone
import re
from typing import Any, Dict, List, Optional, Set, Tuple

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.family import (
    FamilyMember,
    FamilyMemberBiography,
    FamilyMemberPhoto,
    FamilyRelationship,
)
from app.models.gallery import GalleryItem
from app.models.memory import Memory
from app.models.photos import FamilyPhoto, PhotoFamilyMember
from app.models.user import User
from app.schemas.family_tree import (
    DerivedCousinEdge,
    ExplainRelationshipRequest,
    FamilyTreeAskRequest,
    FamilyTreeOverviewResponse,
    FamilyTreeV2Response,
    GenerateBioRequest,
    GenerationGroupResponse,
    MemberBiographyResponse,
    MemberCreateV2,
    MemberResponseV2,
    MemberUpdateV2,
    RelationshipCreateV2,
    RelationshipResponseV2,
    RelationshipUpdateV2,
)
from app.services import sarvam_prism
from app.services.story_generator import _sarvam_chat_completion
from app.utils.dependencies import get_current_user, require_user_family
from app.utils.storage import (
    build_storage_path,
    get_audio_url,
    upload_audio_bytes,
    validate_media_upload,
)

router = APIRouter(prefix="/api/family", tags=["Family Tree"])

_SYMMETRIC_TYPES = {"spouse", "sibling"}
_REVERSE_LABEL = {
    "parent": "child",
    "child": "parent",
    "grandparent": "grandchild",
    "grandchild": "grandparent",
    "spouse": "spouse",
    "sibling": "sibling",
}


# ─── Graph & Generation Helpers ──────────────────────────────────────────────

def _ancestry_arc(from_id: str, to_id: str, rel_type: str) -> Optional[Tuple[str, str, int]]:
    """Return directed (ancestor_id, descendant_id, min_step) if relationship is vertical."""
    if rel_type == "parent":
        return (from_id, to_id, 1)
    if rel_type == "child":
        return (to_id, from_id, 1)
    if rel_type == "grandparent":
        return (from_id, to_id, 2)
    if rel_type == "grandchild":
        return (to_id, from_id, 2)
    return None


def _would_create_cycle(
    edges: List[FamilyRelationship],
    from_id: str,
    to_id: str,
    rel_type: str,
    ignore_edge_id: Optional[str] = None,
) -> bool:
    """Detect whether adding/updating an ancestry edge introduces a parent-child cycle."""
    arc = _ancestry_arc(from_id, to_id, rel_type)
    if arc is None:
        return False
    ancestor, descendant, _ = arc
    if ancestor == descendant:
        return True

    adj: Dict[str, List[str]] = {}
    for edge in edges:
        if ignore_edge_id and edge.id == ignore_edge_id:
            continue
        existing_arc = _ancestry_arc(edge.from_member_id, edge.to_member_id, edge.relationship_type)
        if existing_arc:
            u, v, _ = existing_arc
            adj.setdefault(u, []).append(v)

    # BFS from descendant; if we reach ancestor, adding (ancestor -> descendant) creates a cycle.
    visited: Set[str] = set()
    queue: deque[str] = deque([descendant])
    while queue:
        curr = queue.popleft()
        if curr == ancestor:
            return True
        if curr in visited:
            continue
        visited.add(curr)
        for nxt in adj.get(curr, []):
            if nxt not in visited:
                queue.append(nxt)
    return False


def _infer_generation_hint(member: FamilyMember) -> Optional[int]:
    """Infer a sensible fallback generation rank only when graph edges do not specify one."""
    if member.generation_level and member.generation_level >= 1:
        return member.generation_level
    gen_text = f"{member.generation or ''} {member.relation or ''}".lower()
    if re.search(r"great[\s-]*grand", gen_text):
        return 1
    if re.search(r"grand\s*(parent|mother|father)|nana|nani|dada|dadi|elder", gen_text):
        return 2
    if re.search(r"grand\s*(child|son|daughter)|great[\s-]*neph|great[\s-]*niece", gen_text):
        return 5
    if re.search(r"mother|father|mom|dad|parent|uncle|aunt|chacha|chachi|mama|mami|mausi|bua|fufa|tau|tai", gen_text):
        return 3
    if re.search(r"child|son\b|daughter|kid|niece|nephew", gen_text):
        return 4
    if re.search(r"younger|sibling|cousin|self|brother|sister|husband|wife|spouse", gen_text):
        return 4
    return None


def _compute_dynamic_generations(
    members: List[FamilyMember],
    edges: List[FamilyRelationship],
) -> Dict[str, int]:
    """Compute unrestricted dynamic generation depth (1..N) from verified graph edges."""
    if not members:
        return {}

    member_ids = {m.id for m in members}
    levels: Dict[str, int] = {}

    for m in members:
        levels[m.id] = _infer_generation_hint(m) or 1

    # Gather directed vertical arcs
    arcs: List[Tuple[str, str, int]] = []
    for e in edges:
        if e.from_member_id not in member_ids or e.to_member_id not in member_ids:
            continue
        arc = _ancestry_arc(e.from_member_id, e.to_member_id, e.relationship_type)
        if arc:
            arcs.append(arc)

    # Relax vertical constraints (ancestor -> descendant by +step)
    max_iters = min(max(len(members), 1) + 2, 100)
    for _ in range(max_iters):
        changed = False
        for u, v, step in arcs:
            if levels[v] < levels[u] + step:
                levels[v] = levels[u] + step
                changed = True
        if not changed:
            break

    # Align spouses and siblings to share the highest generation level among them
    sym_pairs = [
        (e.from_member_id, e.to_member_id)
        for e in edges
        if e.relationship_type in _SYMMETRIC_TYPES
        and e.from_member_id in member_ids
        and e.to_member_id in member_ids
    ]
    if sym_pairs:
        for _ in range(3):
            changed = False
            for a, b in sym_pairs:
                target = max(levels[a], levels[b])
                if levels[a] != target:
                    levels[a] = target
                    changed = True
                if levels[b] != target:
                    levels[b] = target
                    changed = True
            if not changed:
                break

    # Re-relax ancestry once more so children always remain below parents
    for _ in range(max_iters):
        changed = False
        for u, v, step in arcs:
            if levels[v] < levels[u] + step:
                levels[v] = levels[u] + step
                changed = True
        if not changed:
            break

    # Explicit numeric generation_level override set by user wins
    for m in members:
        if m.generation_level and m.generation_level >= 1:
            levels[m.id] = m.generation_level

    # Normalize minimum generation level to 1 while preserving relative gaps
    min_level = min(levels.values())
    if min_level != 1:
        shift = min_level - 1
        levels = {mid: lvl - shift for mid, lvl in levels.items()}

    return levels


def _generation_label_and_hint(level: int, total_generations: int) -> Tuple[str, str]:
    """Produce warm, heritage-friendly dynamic labels without capping tree depth at 5."""
    if total_generations >= 5:
        preset = {
            1: ("Generation 1 · Great-Grandparents", "Founding ancestors and family patriarchs/matriarchs"),
            2: ("Generation 2 · Grandparents", "Nana, Nani, Dada, Dadi & grand-uncles/aunts"),
            3: ("Generation 3 · Parents & Siblings", "Parents, uncles, aunts, and their spouses"),
            4: ("Generation 4 · Children & Cousins", "You, siblings, partners, and cousins"),
            5: ("Generation 5 · Grandchildren", "The next generation carrying stories forward"),
        }
        if level in preset:
            return preset[level]
        return (f"Generation {level} · Descendants", f"Extended generation tier {level} in your family tree")

    preset_short = {
        1: ("Generation 1 · Grandparents & Elders", "Roots of the family — Dada, Dadi, Nana, Nani & Elders"),
        2: ("Generation 2 · Parents & Siblings", "Mother, Father, Uncles, Aunts & their siblings"),
        3: ("Generation 3 · Children & Cousins", "Brothers, sisters, partners, and cousins"),
        4: ("Generation 4 · Grandchildren", "Younger family members carrying every memory forward"),
    }
    if level in preset_short:
        return preset_short[level]
    return (f"Generation {level}", f"Family generation tier {level}")


def _compute_derived_cousins(
    members: List[FamilyMember],
    edges: List[FamilyRelationship],
) -> List[DerivedCousinEdge]:
    """Deterministically infer cousin relationships from verified parent + sibling edges."""
    member_ids = {m.id for m in members}
    parents_of: Dict[str, Set[str]] = {mid: set() for mid in member_ids}
    children_of: Dict[str, Set[str]] = {mid: set() for mid in member_ids}
    siblings_of: Dict[str, Set[str]] = {mid: set() for mid in member_ids}

    for e in edges:
        if e.from_member_id not in member_ids or e.to_member_id not in member_ids:
            continue
        if e.relationship_type == "parent":
            parents_of[e.to_member_id].add(e.from_member_id)
            children_of[e.from_member_id].add(e.to_member_id)
        elif e.relationship_type == "child":
            parents_of[e.from_member_id].add(e.to_member_id)
            children_of[e.to_member_id].add(e.from_member_id)
        elif e.relationship_type == "sibling":
            siblings_of[e.from_member_id].add(e.to_member_id)
            siblings_of[e.to_member_id].add(e.from_member_id)

    # Also treat people sharing a common parent as siblings
    for _parent_id, kids in children_of.items():
        kid_list = sorted(kids)
        for i in range(len(kid_list)):
            for j in range(i + 1, len(kid_list)):
                siblings_of[kid_list[i]].add(kid_list[j])
                siblings_of[kid_list[j]].add(kid_list[i])

    seen_pairs: Set[Tuple[str, str]] = set()
    cousins: List[DerivedCousinEdge] = []
    for p1, sibs in siblings_of.items():
        for p2 in sibs:
            for c1 in children_of.get(p1, set()):
                for c2 in children_of.get(p2, set()):
                    if c1 == c2 or c2 in siblings_of.get(c1, set()):
                        continue
                    pair = (min(c1, c2), max(c1, c2))
                    if pair in seen_pairs:
                        continue
                    seen_pairs.add(pair)
                    cousins.append(
                        DerivedCousinEdge(
                            member_a_id=pair[0],
                            member_b_id=pair[1],
                            via_parent_a_id=p1 if c1 == pair[0] else p2,
                            via_parent_b_id=p2 if c1 == pair[0] else p1,
                            label="Cousin",
                        )
                    )
    return cousins


def _find_relationship_path(
    members_by_id: Dict[str, FamilyMember],
    edges: List[FamilyRelationship],
    start_id: str,
    goal_id: str,
) -> Optional[List[Dict[str, str]]]:
    """BFS shortest verified path between two members in the family graph."""
    if start_id == goal_id:
        return []

    adj: Dict[str, List[Tuple[str, str]]] = {}
    for e in edges:
        if e.from_member_id not in members_by_id or e.to_member_id not in members_by_id:
            continue
        adj.setdefault(e.from_member_id, []).append((e.to_member_id, e.relationship_type))
        adj.setdefault(e.to_member_id, []).append(
            (e.from_member_id, _REVERSE_LABEL.get(e.relationship_type, e.relationship_type))
        )

    queue: deque[Tuple[str, List[Dict[str, str]]]] = deque([(start_id, [])])
    visited: Set[str] = {start_id}

    while queue:
        curr, path = queue.popleft()
        for nxt, rel in adj.get(curr, []):
            if nxt in visited:
                continue
            step = {
                "from_id": curr,
                "from_name": members_by_id[curr].name,
                "rel": rel,
                "to_id": nxt,
                "to_name": members_by_id[nxt].name,
            }
            next_path = path + [step]
            if nxt == goal_id:
                return next_path
            visited.add(nxt)
            queue.append((nxt, next_path))
    return None


def _compute_overview(
    members: List[FamilyMember],
    levels: Dict[str, int],
) -> FamilyTreeOverviewResponse:
    total = len(members)
    unique_levels = sorted(set(levels.values())) if levels else []
    total_gens = len(unique_levels)

    gp_count = 0
    parent_count = 0
    child_gc_count = 0
    for m in members:
        lvl = levels.get(m.id, 1)
        gen_str = f"{m.generation or ''} {m.relation or ''}".lower()
        if re.search(r"grand\s*(parent|mother|father)|nana|nani|dada|dadi|great[\s-]*grand", gen_str) or (
            total_gens >= 3 and lvl == 1
        ):
            gp_count += 1
        elif re.search(r"mother|father|mom|dad|parent|uncle|aunt|chacha|chachi|mama|mami|mausi|bua|tau|tai", gen_str) or (
            total_gens >= 3 and lvl == 2
        ):
            parent_count += 1
        elif re.search(r"child|son\b|daughter|kid|grand\s*(child|son|daughter)|niece|nephew", gen_str) or (
            total_gens >= 3 and lvl >= 3
        ):
            child_gc_count += 1

    return FamilyTreeOverviewResponse(
        total_members=total,
        total_generations=total_gens,
        grandparents_count=gp_count,
        parents_count=parent_count,
        children_grandchildren_count=child_gc_count,
    )


# ─── Ownership & Serialization Helpers ───────────────────────────────────────

def _owned_member(member_id: str, workspace_id: str, db: Session) -> FamilyMember:
    member = (
        db.query(FamilyMember)
        .filter(FamilyMember.id == member_id, FamilyMember.family_id == workspace_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Family member not found.")
    return member


def _owned_relationship(relationship_id: str, workspace_id: str, db: Session) -> FamilyRelationship:
    rel = (
        db.query(FamilyRelationship)
        .filter(FamilyRelationship.id == relationship_id, FamilyRelationship.family_id == workspace_id)
        .first()
    )
    if not rel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Relationship not found.")
    return rel


def _relationship_to_response(rel: FamilyRelationship) -> RelationshipResponseV2:
    return RelationshipResponseV2(
        id=rel.id,
        workspace_id=rel.family_id,
        user_id=rel.user_id,
        from_member_id=rel.from_member_id,
        to_member_id=rel.to_member_id,
        relationship_type=rel.relationship_type,
        notes=rel.notes,
        derived=False,
        created_at=rel.created_at,
    )


async def _serialize_member(
    member: FamilyMember,
    db: Session,
    *,
    generation_level: int = 1,
    memory_counts: Optional[Dict[str, int]] = None,
    photo_counts: Optional[Dict[str, int]] = None,
) -> MemberResponseV2:
    resolved_photo_url = member.photo_url
    if member.photo_storage_path:
        signed = await get_audio_url(member.photo_storage_path)
        if signed:
            resolved_photo_url = signed

    if memory_counts is None:
        mem_cnt = (
            db.query(func.count(Memory.id))
            .filter(Memory.family_id == member.family_id, Memory.family_member_id == member.id)
            .scalar()
            or 0
        )
    else:
        mem_cnt = memory_counts.get(member.id, 0)

    if photo_counts is None:
        p_cnt_v2 = (
            db.query(func.count(PhotoFamilyMember.id))
            .filter(
                PhotoFamilyMember.workspace_id == member.family_id,
                PhotoFamilyMember.family_member_id == member.id,
            )
            .scalar()
            or 0
        )
        p_cnt_legacy = (
            db.query(func.count(GalleryItem.id))
            .filter(GalleryItem.family_id == member.family_id, GalleryItem.family_member_id == member.id)
            .scalar()
            or 0
        )
        photo_cnt = p_cnt_v2 + p_cnt_legacy
    else:
        photo_cnt = photo_counts.get(member.id, 0)

    latest_bio = member.biographies[0] if member.biographies else None
    latest_bio_resp = MemberBiographyResponse.model_validate(latest_bio) if latest_bio else None

    return MemberResponseV2(
        id=member.id,
        workspace_id=member.family_id,
        user_id=member.user_id,
        name=member.name,
        relation=member.relation,
        generation=member.generation,
        generation_level=generation_level,
        role=member.role,
        gender=member.gender,
        birth_year=member.birth_year,
        birth_date=member.birth_date,
        death_date=member.death_date,
        city=member.city,
        location=member.location,
        language=member.language,
        phone=member.phone,
        email=member.email,
        bio=member.bio,
        photo_url=resolved_photo_url,
        memory_count=mem_cnt,
        photo_count=photo_cnt,
        latest_biography=latest_bio_resp,
        created_at=member.created_at,
        updated_at=member.updated_at or member.created_at,
    )


def _member_counts(workspace_id: str, db: Session) -> Tuple[Dict[str, int], Dict[str, int]]:
    mem_rows = (
        db.query(Memory.family_member_id, func.count(Memory.id))
        .filter(Memory.family_id == workspace_id, Memory.family_member_id.isnot(None))
        .group_by(Memory.family_member_id)
        .all()
    )
    mem_counts = {row[0]: row[1] for row in mem_rows}

    photo_counts: Dict[str, int] = {}
    for mid, cnt in (
        db.query(PhotoFamilyMember.family_member_id, func.count(PhotoFamilyMember.id))
        .filter(PhotoFamilyMember.workspace_id == workspace_id)
        .group_by(PhotoFamilyMember.family_member_id)
        .all()
    ):
        photo_counts[mid] = photo_counts.get(mid, 0) + cnt
    for mid, cnt in (
        db.query(GalleryItem.family_member_id, func.count(GalleryItem.id))
        .filter(GalleryItem.family_id == workspace_id, GalleryItem.family_member_id.isnot(None))
        .group_by(GalleryItem.family_member_id)
        .all()
    ):
        photo_counts[mid] = photo_counts.get(mid, 0) + cnt
    return mem_counts, photo_counts


# ─── 13 Required Family Tree Endpoints ───────────────────────────────────────

@router.post("/members", response_model=MemberResponseV2, status_code=status.HTTP_201_CREATED)
async def create_member(
    payload: MemberCreateV2,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    if payload.birth_date and payload.death_date and payload.death_date < payload.birth_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Date of death cannot be earlier than date of birth.",
        )

    birth_year = payload.birth_year or (payload.birth_date.year if payload.birth_date else None)
    city = payload.city.strip() if payload.city else (
        payload.location.split(",")[0].strip() if payload.location else None
    )

    member = FamilyMember(
        family_id=workspace_id,
        user_id=current_user.id,
        name=payload.name.strip(),
        relation=payload.relation.strip(),
        generation=payload.generation.strip() if payload.generation else None,
        generation_level=payload.generation_level,
        role=payload.role.strip() if payload.role else "Contributor",
        gender=payload.gender.strip() if payload.gender else None,
        birth_year=birth_year,
        birth_date=payload.birth_date,
        death_date=payload.death_date,
        city=city or None,
        location=payload.location.strip() if payload.location else (city or None),
        language=payload.language.strip() if payload.language else None,
        phone=payload.phone.strip() if payload.phone else None,
        email=payload.email.strip() if payload.email else None,
        bio=payload.bio.strip() if payload.bio else None,
        photo_url=payload.photo_url.strip() if payload.photo_url else None,
    )
    db.add(member)
    db.flush()

    if payload.bio and payload.bio.strip():
        db.add(
            FamilyMemberBiography(
                workspace_id=workspace_id,
                user_id=current_user.id,
                family_member_id=member.id,
                biography_text=payload.bio.strip(),
                language="en-IN",
                source="manual",
            )
        )

    # Optional initial relationship link to an existing member
    if payload.related_member_id and payload.relationship_type:
        _owned_member(payload.related_member_id, workspace_id, db)
        edge = FamilyRelationship(
            family_id=workspace_id,
            user_id=current_user.id,
            from_member_id=member.id,
            to_member_id=payload.related_member_id,
            relationship_type=payload.relationship_type,
        )
        db.add(edge)

    db.commit()
    db.refresh(member)

    all_members = db.query(FamilyMember).filter(FamilyMember.family_id == workspace_id).all()
    all_edges = db.query(FamilyRelationship).filter(FamilyRelationship.family_id == workspace_id).all()
    levels = _compute_dynamic_generations(all_members, all_edges)
    return await _serialize_member(member, db, generation_level=levels.get(member.id, 1))


@router.post("/members/{member_id}/photo", response_model=MemberResponseV2)
async def upload_member_profile_photo(
    member_id: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    member = _owned_member(member_id, workspace_id, db)
    data, ext, mime_type = await validate_media_upload(file)
    if ext == ".pdf":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Profile photo must be JPG, PNG, or WebP.",
        )

    storage_path = build_storage_path(workspace_id, "members", ext)
    signed_url = await upload_audio_bytes(storage_path, data, mime_type)

    # Mark existing primary portraits secondary
    db.query(FamilyMemberPhoto).filter(
        FamilyMemberPhoto.workspace_id == workspace_id,
        FamilyMemberPhoto.family_member_id == member.id,
    ).update({"is_primary": False}, synchronize_session=False)

    db.add(
        FamilyMemberPhoto(
            workspace_id=workspace_id,
            user_id=current_user.id,
            family_member_id=member.id,
            storage_path=storage_path,
            photo_url=signed_url,
            is_primary=True,
            caption=f"Profile portrait of {member.name}",
        )
    )
    member.photo_storage_path = storage_path
    member.photo_url = None
    db.commit()
    db.refresh(member)

    all_members = db.query(FamilyMember).filter(FamilyMember.family_id == workspace_id).all()
    all_edges = db.query(FamilyRelationship).filter(FamilyRelationship.family_id == workspace_id).all()
    levels = _compute_dynamic_generations(all_members, all_edges)
    return await _serialize_member(member, db, generation_level=levels.get(member.id, 1))


@router.get("/members", response_model=List[MemberResponseV2])
async def list_members(
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    members = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == workspace_id)
        .order_by(FamilyMember.created_at.asc())
        .all()
    )
    edges = db.query(FamilyRelationship).filter(FamilyRelationship.family_id == workspace_id).all()
    levels = _compute_dynamic_generations(members, edges)
    mem_counts, photo_counts = _member_counts(workspace_id, db)

    return [
        await _serialize_member(
            m,
            db,
            generation_level=levels.get(m.id, 1),
            memory_counts=mem_counts,
            photo_counts=photo_counts,
        )
        for m in members
    ]


@router.get("/members/{member_id}", response_model=MemberResponseV2)
async def get_member(
    member_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    member = _owned_member(member_id, workspace_id, db)
    all_members = db.query(FamilyMember).filter(FamilyMember.family_id == workspace_id).all()
    all_edges = db.query(FamilyRelationship).filter(FamilyRelationship.family_id == workspace_id).all()
    levels = _compute_dynamic_generations(all_members, all_edges)
    return await _serialize_member(member, db, generation_level=levels.get(member.id, 1))


@router.put("/members/{member_id}", response_model=MemberResponseV2)
async def update_member(
    member_id: str,
    payload: MemberUpdateV2,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    member = _owned_member(member_id, workspace_id, db)

    next_birth = payload.birth_date if payload.birth_date is not None else member.birth_date
    next_death = payload.death_date if payload.death_date is not None else member.death_date
    if next_birth and next_death and next_death < next_birth:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Date of death cannot be earlier than date of birth.",
        )

    if payload.name is not None:
        member.name = payload.name.strip()
    if payload.relation is not None:
        member.relation = payload.relation.strip()
    if payload.generation is not None:
        member.generation = payload.generation.strip() or None
    if payload.generation_level is not None:
        member.generation_level = payload.generation_level
    if payload.role is not None:
        member.role = payload.role.strip() or None
    if payload.gender is not None:
        member.gender = payload.gender.strip() or None
    if payload.birth_date is not None:
        member.birth_date = payload.birth_date
        if payload.birth_year is None:
            member.birth_year = payload.birth_date.year
    if payload.birth_year is not None:
        member.birth_year = payload.birth_year
    if payload.death_date is not None:
        member.death_date = payload.death_date
    if payload.city is not None:
        member.city = payload.city.strip() or None
    if payload.location is not None:
        member.location = payload.location.strip() or None
        if payload.city is None and member.location:
            member.city = member.location.split(",")[0].strip() or None
    if payload.language is not None:
        member.language = payload.language.strip() or None
    if payload.phone is not None:
        member.phone = payload.phone.strip() or None
    if payload.email is not None:
        member.email = payload.email.strip() or None
    if payload.photo_url is not None:
        member.photo_url = payload.photo_url.strip() or None
        member.photo_storage_path = None
    if payload.bio is not None:
        member.bio = payload.bio.strip() or None
        if member.bio:
            db.add(
                FamilyMemberBiography(
                    workspace_id=workspace_id,
                    user_id=current_user.id,
                    family_member_id=member.id,
                    biography_text=member.bio,
                    language="en-IN",
                    source="manual",
                )
            )

    db.commit()
    db.refresh(member)

    all_members = db.query(FamilyMember).filter(FamilyMember.family_id == workspace_id).all()
    all_edges = db.query(FamilyRelationship).filter(FamilyRelationship.family_id == workspace_id).all()
    levels = _compute_dynamic_generations(all_members, all_edges)
    return await _serialize_member(member, db, generation_level=levels.get(member.id, 1))


@router.delete("/members/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_member(
    member_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Safely remove a family member without deleting their memories or photographs."""
    member = _owned_member(member_id, workspace_id, db)

    # Preserve all linked memories & photos by explicitly unlinking foreign keys first.
    db.query(Memory).filter(
        Memory.family_id == workspace_id,
        Memory.family_member_id == member.id,
    ).update({"family_member_id": None}, synchronize_session=False)

    db.query(GalleryItem).filter(
        GalleryItem.family_id == workspace_id,
        GalleryItem.family_member_id == member.id,
    ).update({"family_member_id": None}, synchronize_session=False)

    db.query(PhotoFamilyMember).filter(
        PhotoFamilyMember.workspace_id == workspace_id,
        PhotoFamilyMember.family_member_id == member.id,
    ).delete(synchronize_session=False)

    db.query(FamilyRelationship).filter(
        FamilyRelationship.family_id == workspace_id,
        or_(
            FamilyRelationship.from_member_id == member.id,
            FamilyRelationship.to_member_id == member.id,
        ),
    ).delete(synchronize_session=False)

    db.delete(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/relationships",
    response_model=RelationshipResponseV2,
    status_code=status.HTTP_201_CREATED,
)
def create_relationship(
    payload: RelationshipCreateV2,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    if payload.from_member_id == payload.to_member_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A family member cannot be linked to themselves.",
        )

    _owned_member(payload.from_member_id, workspace_id, db)
    _owned_member(payload.to_member_id, workspace_id, db)

    existing_edges = (
        db.query(FamilyRelationship)
        .filter(FamilyRelationship.family_id == workspace_id)
        .all()
    )

    # Deduplicate symmetric & exact edges
    for edge in existing_edges:
        if (
            edge.from_member_id == payload.from_member_id
            and edge.to_member_id == payload.to_member_id
            and edge.relationship_type == payload.relationship_type
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This exact relationship is already saved.",
            )
        if (
            payload.relationship_type in _SYMMETRIC_TYPES
            and edge.from_member_id == payload.to_member_id
            and edge.to_member_id == payload.from_member_id
            and edge.relationship_type == payload.relationship_type
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"These family members are already linked as {payload.relationship_type}s.",
            )
        if (
            edge.from_member_id == payload.to_member_id
            and edge.to_member_id == payload.from_member_id
            and _REVERSE_LABEL.get(edge.relationship_type) == payload.relationship_type
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The inverse of this relationship is already recorded.",
            )

    if _would_create_cycle(
        existing_edges,
        payload.from_member_id,
        payload.to_member_id,
        payload.relationship_type,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid relationship: this link would create a circular family ancestry loop.",
        )

    rel = FamilyRelationship(
        family_id=workspace_id,
        user_id=current_user.id,
        from_member_id=payload.from_member_id,
        to_member_id=payload.to_member_id,
        relationship_type=payload.relationship_type,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(rel)
    db.commit()
    db.refresh(rel)
    return _relationship_to_response(rel)


@router.get("/relationships", response_model=List[RelationshipResponseV2])
def list_relationships(
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    edges = (
        db.query(FamilyRelationship)
        .filter(FamilyRelationship.family_id == workspace_id)
        .order_by(FamilyRelationship.created_at.asc())
        .all()
    )
    return [_relationship_to_response(e) for e in edges]


@router.put("/relationships/{relationship_id}", response_model=RelationshipResponseV2)
def update_relationship(
    relationship_id: str,
    payload: RelationshipUpdateV2,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    rel = _owned_relationship(relationship_id, workspace_id, db)
    next_type = payload.relationship_type or rel.relationship_type

    existing_edges = (
        db.query(FamilyRelationship)
        .filter(FamilyRelationship.family_id == workspace_id)
        .all()
    )

    if _would_create_cycle(
        existing_edges,
        rel.from_member_id,
        rel.to_member_id,
        next_type,
        ignore_edge_id=rel.id,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid update: changing this relationship would create a circular ancestry loop.",
        )

    rel.relationship_type = next_type
    if payload.notes is not None:
        rel.notes = payload.notes.strip() or None
    db.commit()
    db.refresh(rel)
    return _relationship_to_response(rel)


@router.delete("/relationships/{relationship_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_relationship(
    relationship_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    rel = _owned_relationship(relationship_id, workspace_id, db)
    db.delete(rel)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/tree", response_model=FamilyTreeV2Response)
async def get_family_tree(
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    members = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == workspace_id)
        .order_by(FamilyMember.created_at.asc())
        .all()
    )
    edges = (
        db.query(FamilyRelationship)
        .filter(FamilyRelationship.family_id == workspace_id)
        .order_by(FamilyRelationship.created_at.asc())
        .all()
    )
    levels = _compute_dynamic_generations(members, edges)
    mem_counts, photo_counts = _member_counts(workspace_id, db)

    serialized_members = [
        await _serialize_member(
            m,
            db,
            generation_level=levels.get(m.id, 1),
            memory_counts=mem_counts,
            photo_counts=photo_counts,
        )
        for m in members
    ]

    grouped: Dict[int, List[MemberResponseV2]] = {}
    for sm in serialized_members:
        grouped.setdefault(sm.generation_level, []).append(sm)

    total_gens = len(grouped)
    generations: List[GenerationGroupResponse] = []
    for idx, lvl in enumerate(sorted(grouped.keys()), start=1):
        label, hint = _generation_label_and_hint(idx, total_gens)
        generations.append(
            GenerationGroupResponse(
                level=lvl,
                label=label,
                hint=hint,
                member_count=len(grouped[lvl]),
                members=grouped[lvl],
            )
        )

    overview = _compute_overview(members, levels)
    cousins = _compute_derived_cousins(members, edges)

    return FamilyTreeV2Response(
        workspace_id=workspace_id,
        overview=overview,
        members=serialized_members,
        relationships=[_relationship_to_response(e) for e in edges],
        derived_cousins=cousins,
        generations=generations,
    )


@router.get("/generations", response_model=List[GenerationGroupResponse])
async def get_family_generations(
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    tree = await get_family_tree(workspace_id=workspace_id, db=db)
    return tree.generations


@router.get("/members/{member_id}/memories")
async def get_member_memories(
    member_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    member = _owned_member(member_id, workspace_id, db)
    rows = (
        db.query(Memory)
        .filter(Memory.family_id == workspace_id, Memory.family_member_id == member.id)
        .order_by(Memory.memory_date.desc(), Memory.created_at.desc())
        .all()
    )
    items: List[Dict[str, Any]] = []
    for m in rows:
        items.append({
            "id": m.id,
            "title": m.title,
            "memory_date": m.memory_date.isoformat() if m.memory_date else None,
            "year": m.memory_date.year if m.memory_date else None,
            "language": m.language,
            "category": m.category,
            "location": m.location,
            "summary": m.summary,
            "transcript": m.transcript,
            "generated_story": m.generated_story,
            "audio_url": await get_audio_url(m.audio_storage_path) if m.audio_storage_path else None,
            "duration_seconds": m.duration_seconds,
            "created_at": m.created_at.isoformat() if m.created_at else None,
        })
    return items


@router.get("/members/{member_id}/photos")
async def get_member_photos(
    member_id: str,
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    member = _owned_member(member_id, workspace_id, db)
    results: List[Dict[str, Any]] = []
    seen_ids: Set[str] = set()

    # 1. Tagged photos in Feature 03 family_photos
    tagged = (
        db.query(FamilyPhoto)
        .join(PhotoFamilyMember, PhotoFamilyMember.photo_id == FamilyPhoto.id)
        .filter(
            FamilyPhoto.workspace_id == workspace_id,
            PhotoFamilyMember.workspace_id == workspace_id,
            PhotoFamilyMember.family_member_id == member.id,
        )
        .order_by(FamilyPhoto.event_date.desc().nullslast(), FamilyPhoto.created_at.desc())
        .all()
    )
    for p in tagged:
        seen_ids.add(p.id)
        results.append({
            "id": p.id,
            "source": "gallery",
            "title": p.title,
            "caption": p.caption or p.description,
            "event_date": p.event_date.isoformat() if p.event_date else None,
            "year": p.year,
            "location": p.location or p.city,
            "media_url": await get_audio_url(p.storage_path),
            "is_portrait": False,
        })

    # 2. Legacy gallery_items
    legacy = (
        db.query(GalleryItem)
        .filter(GalleryItem.family_id == workspace_id, GalleryItem.family_member_id == member.id)
        .order_by(GalleryItem.photo_date.desc().nullslast(), GalleryItem.created_at.desc())
        .all()
    )
    for item in legacy:
        if item.id in seen_ids:
            continue
        results.append({
            "id": item.id,
            "source": "heritage_gallery",
            "title": item.title,
            "caption": item.caption,
            "event_date": item.photo_date.isoformat() if item.photo_date else None,
            "year": item.year,
            "location": item.location,
            "media_url": await get_audio_url(item.storage_path) if item.storage_path else None,
            "is_portrait": False,
        })

    # 3. Profile portraits saved for this family member
    portraits = (
        db.query(FamilyMemberPhoto)
        .filter(
            FamilyMemberPhoto.workspace_id == workspace_id,
            FamilyMemberPhoto.family_member_id == member.id,
        )
        .order_by(FamilyMemberPhoto.is_primary.desc(), FamilyMemberPhoto.created_at.desc())
        .all()
    )
    for port in portraits:
        media_url = await get_audio_url(port.storage_path) if port.storage_path else port.photo_url
        results.append({
            "id": port.id,
            "source": "portrait",
            "title": port.caption or f"Portrait of {member.name}",
            "caption": port.caption,
            "event_date": None,
            "year": None,
            "location": member.location or member.city,
            "media_url": media_url,
            "is_portrait": True,
        })

    return results


# ─── Sarvam AI Family Tree Intelligence ──────────────────────────────────────

@router.post("/members/{member_id}/biography/generate")
async def generate_member_biography(
    member_id: str,
    payload: GenerateBioRequest,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Generate a warm family biography strictly from verified database records via Sarvam 105B."""
    member = _owned_member(member_id, workspace_id, db)
    all_members = {
        m.id: m
        for m in db.query(FamilyMember).filter(FamilyMember.family_id == workspace_id).all()
    }
    edges = db.query(FamilyRelationship).filter(FamilyRelationship.family_id == workspace_id).all()

    verified_links: List[str] = []
    for e in edges:
        if e.from_member_id == member.id and e.to_member_id in all_members:
            verified_links.append(f"{member.name} is {e.relationship_type} of {all_members[e.to_member_id].name}")
        elif e.to_member_id == member.id and e.from_member_id in all_members:
            rev = _REVERSE_LABEL.get(e.relationship_type, e.relationship_type)
            verified_links.append(f"{member.name} is {rev} of {all_members[e.from_member_id].name}")

    memories = (
        db.query(Memory)
        .filter(Memory.family_id == workspace_id, Memory.family_member_id == member.id)
        .order_by(Memory.memory_date.asc())
        .limit(8)
        .all()
    )
    mem_snippets = [
        f"- {m.title} ({m.memory_date.isoformat() if m.memory_date else 'undated'}): {(m.summary or m.generated_story or m.transcript or '')[:260]}"
        for m in memories
    ]

    facts = [
        f"Name: {member.name}",
        f"Recorded role/relation: {member.relation}",
        f"Gender: {member.gender}" if member.gender else "",
        f"Date of birth: {member.birth_date.isoformat()}" if member.birth_date else (f"Birth year: {member.birth_year}" if member.birth_year else ""),
        f"Date of death: {member.death_date.isoformat()}" if member.death_date else "",
        f"City/location: {member.location or member.city}" if (member.location or member.city) else "",
        f"Preferred language: {member.language}" if member.language else "",
        f"Family notes: {member.bio}" if member.bio else "",
        ("Verified family relationships:\n" + "\n".join(verified_links)) if verified_links else "Verified family relationships: none recorded yet.",
        ("Recorded family memories:\n" + "\n".join(mem_snippets)) if mem_snippets else "Recorded family memories: none linked yet.",
    ]
    fact_block = "\n".join(line for line in facts if line)

    system_prompt = (
        "You are a respectful family historian for 'Yaadon Ka Safar'. "
        "Write a warm, clear, factual family biography (1 to 2 concise paragraphs) strictly using the verified database facts provided. "
        "STRICT RULES:\n"
        "1. NEVER invent dates, relatives, occupations, stories, cities, or events not present in the facts.\n"
        "2. Write in the exact language specified by the language code (e.g. hi-IN = Hindi Devanagari, en-IN = English).\n"
        "3. Do not use headings or bullet points."
    )
    user_prompt = f"Target language code: {payload.language_code}\n\nVerified records:\n{fact_block}"

    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.2,
        max_tokens=500,
        service_key="sarvam_105b",
        db=db,
        user_id=current_user.id,
        family_id=workspace_id,
    )

    bio_text = result["content"]
    saved_record = None
    if payload.save:
        bio_row = FamilyMemberBiography(
            workspace_id=workspace_id,
            user_id=current_user.id,
            family_member_id=member.id,
            biography_text=bio_text,
            language=payload.language_code,
            source="sarvam_105b",
        )
        db.add(bio_row)
        member.bio = bio_text
        db.commit()
        db.refresh(bio_row)
        saved_record = MemberBiographyResponse.model_validate(bio_row).model_dump(mode="json")

    return {
        "member_id": member.id,
        "biography": bio_text,
        "language_code": payload.language_code,
        "model": result["model"],
        "saved": saved_record,
    }


@router.post("/ai/explain-relationship")
async def explain_relationship(
    payload: ExplainRelationshipRequest,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Find the verified graph path between two relatives and explain it simply via Sarvam 105B."""
    member_a = _owned_member(payload.member_a_id, workspace_id, db)
    member_b = _owned_member(payload.member_b_id, workspace_id, db)

    all_members = {
        m.id: m
        for m in db.query(FamilyMember).filter(FamilyMember.family_id == workspace_id).all()
    }
    edges = db.query(FamilyRelationship).filter(FamilyRelationship.family_id == workspace_id).all()

    path = _find_relationship_path(all_members, edges, member_a.id, member_b.id)
    if path is None:
        return {
            "connected": False,
            "path": [],
            "explanation": (
                f"No verified relationship path is currently recorded between {member_a.name} "
                f"and {member_b.name}. Add connecting links in the Family Tree so I can explain "
                "their exact relationship without guessing."
            ),
            "model": None,
        }
    if len(path) == 0:
        return {
            "connected": True,
            "path": [],
            "explanation": f"{member_a.name} and {member_b.name} are the same family member.",
            "model": None,
        }

    chain_text = "\n".join(
        f"{idx}. {step['from_name']} is the {step['rel']} of {step['to_name']}."
        for idx, step in enumerate(path, start=1)
    )
    system_prompt = (
        "You are a warm, accurate family tree guide for 'Yaadon Ka Safar'. "
        "Explain the relationship between two family members in 1 to 2 simple, friendly sentences "
        "using ONLY the exact verified relationship chain provided. "
        "NEVER invent extra people or contradict the chain. "
        "Write in the requested target language code."
    )
    user_prompt = (
        f"Target language code: {payload.language_code}\n"
        f"Person A: {member_a.name}\n"
        f"Person B: {member_b.name}\n\n"
        f"Verified database chain:\n{chain_text}"
    )

    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.1,
        max_tokens=220,
        service_key="sarvam_105b",
        db=db,
        user_id=current_user.id,
        family_id=workspace_id,
    )
    return {
        "connected": True,
        "path": path,
        "explanation": result["content"],
        "model": result["model"],
    }


@router.post("/ai/ask")
async def ask_family_tree_ai(
    payload: FamilyTreeAskRequest,
    current_user: User = Depends(get_current_user),
    workspace_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    """Classify the family request with Sarvam Prism and answer strictly from DB records via Sarvam 105B."""
    members = db.query(FamilyMember).filter(FamilyMember.family_id == workspace_id).all()
    edges = db.query(FamilyRelationship).filter(FamilyRelationship.family_id == workspace_id).all()
    levels = _compute_dynamic_generations(members, edges)
    cousins = _compute_derived_cousins(members, edges)
    members_by_id = {m.id: m for m in members}

    # 1. Classify intent via Sarvam Prism (graceful fallback if Prism endpoint unavailable)
    prism_intent = "family_connections"
    prism_payload: Optional[Any] = None
    try:
        prism_payload = await sarvam_prism.evaluate_decisions(
            state=payload.question,
            questions={
                "workflow_intent": {
                    "type": "choice",
                    "instructions": "Classify this family tree question into the best workflow.",
                    "criteria": {
                        "relationship_lookup": "Asking how two relatives are connected, who someone's parents/siblings/cousins/grandparents are.",
                        "generation_overview": "Asking about generations, counts, elders, or youngest members.",
                        "member_biography": "Asking about a person's birth date, city, life details, or biography.",
                        "missing_info": "Asking what records or relationships are missing or what to ask relatives.",
                        "general_family": "Other questions about the saved family tree.",
                    },
                },
                "needs_verified_graph": {
                    "type": "noul",
                    "instructions": "Does answering this question require checking verified family relationship links?",
                },
            },
            db=db,
            user_id=current_user.id,
            family_id=workspace_id,
        )
        if isinstance(prism_payload, dict):
            decisions = prism_payload.get("decisions") or prism_payload.get("results") or prism_payload
            if isinstance(decisions, dict):
                wf = decisions.get("workflow_intent")
                if isinstance(wf, dict):
                    prism_intent = str(wf.get("value") or wf.get("choice") or wf.get("decision") or prism_intent)
                elif isinstance(wf, str):
                    prism_intent = wf
    except HTTPException:
        prism_intent = "family_connections"

    # 2. Build deterministic grounded family graph context
    member_lines = [
        f"- {m.name} | Role/Relation: {m.relation} | Generation {levels.get(m.id, 1)}"
        + (f" | Born: {m.birth_date.isoformat()}" if m.birth_date else (f" | Birth Year: {m.birth_year}" if m.birth_year else ""))
        + (f" | Passed: {m.death_date.isoformat()}" if m.death_date else "")
        + (f" | City: {m.city or m.location}" if (m.city or m.location) else "")
        + (f" | Bio: {m.bio[:180]}" if m.bio else "")
        for m in members[:80]
    ]
    edge_lines = [
        f"- {members_by_id[e.from_member_id].name} is {e.relationship_type} of {members_by_id[e.to_member_id].name}"
        for e in edges[:160]
        if e.from_member_id in members_by_id and e.to_member_id in members_by_id
    ]
    cousin_lines = [
        f"- {members_by_id[c.member_a_id].name} and {members_by_id[c.member_b_id].name} are cousins (via {members_by_id[c.via_parent_a_id].name} and {members_by_id[c.via_parent_b_id].name})"
        for c in cousins[:60]
        if c.member_a_id in members_by_id and c.member_b_id in members_by_id
    ]

    context = (
        f"Workflow Intent (Sarvam Prism): {prism_intent}\n"
        f"Total Family Members: {len(members)}\n"
        f"Total Generations: {len(set(levels.values())) if levels else 0}\n\n"
        "Verified Family Members:\n" + ("\n".join(member_lines) if member_lines else "None saved yet.") + "\n\n"
        "Verified Relationships:\n" + ("\n".join(edge_lines) if edge_lines else "None saved yet.") + "\n\n"
        "Derived Cousins (from parent + sibling links):\n" + ("\n".join(cousin_lines) if cousin_lines else "None derived yet.")
    )

    system_prompt = (
        "You are the truthful family tree assistant for 'Yaadon Ka Safar'. "
        "STRICT RULES:\n"
        "1. Answer ONLY using facts explicitly listed in Verified Family Members, Verified Relationships, and Derived Cousins.\n"
        "2. If a relationship or fact is NOT present in the database records, state clearly that it is not recorded yet in the family tree.\n"
        "3. NEVER invent relatives, spouses, parents, dates, or stories.\n"
        "4. Respond clearly in the requested language code."
    )
    user_prompt = f"Target language code: {payload.language_code}\n\n{context}\n\nUser Question: {payload.question.strip()}"

    result = await _sarvam_chat_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.1,
        max_tokens=450,
        service_key="sarvam_105b",
        db=db,
        user_id=current_user.id,
        family_id=workspace_id,
    )

    return {
        "answer": result["content"],
        "intent": prism_intent,
        "prism_used": prism_payload is not None,
        "model": result["model"],
        "total_members": len(members),
        "total_relationships": len(edges),
    }
