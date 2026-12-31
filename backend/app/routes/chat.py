from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.family import FamilyMember, FamilyRelationship
from app.models.user import User
from app.schemas.chat import ChatAnswerResponse, ChatQuestionRequest, ChatSource
from app.services.memory_search import search_relevant_memories
from app.services.story_generator import answer_family_question
from app.utils.config import get_settings
from app.utils.dependencies import get_current_user, require_user_family

router = APIRouter(prefix="/api/chat", tags=["Ask Family History"])


def _build_family_tree_summary(db: Session, family_id: str) -> str:
    members = (
        db.query(FamilyMember)
        .filter(FamilyMember.family_id == family_id)
        .order_by(FamilyMember.created_at.asc())
        .all()
    )
    if not members:
        return ""

    member_by_id = {m.id: m for m in members}
    lines = [f"Total recorded family members: {len(members)}"]
    for m in members:
        details = [m.name, f"relation: {m.relation}"]
        if m.generation:
            details.append(f"generation: {m.generation}")
        if m.birth_date:
            details.append(f"born: {m.birth_date.isoformat()}")
        elif m.birth_year:
            details.append(f"birth year: {m.birth_year}")
        if m.location:
            details.append(f"location: {m.location}")
        lines.append("- " + " | ".join(details))

    edges = (
        db.query(FamilyRelationship)
        .filter(FamilyRelationship.family_id == family_id)
        .all()
    )
    if edges:
        lines.append("Recorded family links:")
        for e in edges:
            src = member_by_id.get(e.from_member_id)
            dst = member_by_id.get(e.to_member_id)
            if src and dst:
                lines.append(f"- {src.name} is {e.relationship_type} of {dst.name}")

    return "\n".join(lines)


@router.post("/ask", response_model=ChatAnswerResponse)
async def ask_family_history(
    payload: ChatQuestionRequest,
    current_user: User = Depends(get_current_user),
    family_id: str = Depends(require_user_family),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    matches = search_relevant_memories(
        db=db,
        family_id=family_id,
        question=payload.question,
        family_member_id=payload.family_member_id,
        limit=payload.max_sources,
    )
    tree_summary = (
        _build_family_tree_summary(db, family_id)
        if payload.include_family_tree
        else ""
    )

    if not matches and not tree_summary:
        return ChatAnswerResponse(
            question=payload.question.strip(),
            answer=(
                "I could not find any saved family memories or family tree records that mention this topic. "
                "Try adding family members to the tree or recording a new story."
            ),
            grounded=False,
            model=settings.SARVAM_LLM_MODEL,
            sources=[],
        )

    context_items = []
    sources = []
    for memory, _score in matches:
        content = (
            memory.generated_story
            or memory.transcript
            or memory.description
            or ""
        ).strip()
        member_name = memory.family_member.name if memory.family_member else None
        context_items.append({
            "title": memory.title,
            "member_name": member_name,
            "memory_date": memory.memory_date.isoformat(),
            "content": content[:1500],
        })
        sources.append(
            ChatSource(
                memory_id=memory.id,
                title=memory.title,
                member_name=member_name,
                memory_date=memory.memory_date,
                excerpt=(content[:200] + "…") if len(content) > 200 else content,
            )
        )

    llm_result = await answer_family_question(
        question=payload.question,
        context_items=context_items,
        family_tree_summary=tree_summary,
        db=db,
        user_id=current_user.id,
        family_id=family_id,
    )

    return ChatAnswerResponse(
        question=payload.question.strip(),
        answer=llm_result["content"],
        grounded=bool(matches or tree_summary),
        model=llm_result["model"],
        sources=sources,
    )
