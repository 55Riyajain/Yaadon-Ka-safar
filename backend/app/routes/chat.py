from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.chat import ChatAnswerResponse, ChatQuestionRequest, ChatSource
from app.services.memory_search import search_relevant_memories
from app.services.story_generator import answer_family_question
from app.utils.config import get_settings
from app.utils.dependencies import require_user_family

router = APIRouter(prefix="/api/chat", tags=["Ask Family History"])


@router.post("/ask", response_model=ChatAnswerResponse)
async def ask_family_history(
    payload: ChatQuestionRequest,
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

    if not matches:
        return ChatAnswerResponse(
            question=payload.question.strip(),
            answer=(
                "I could not find any saved family memories that mention this topic. "
                "Try recording a new story or asking with different keywords."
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
    )

    return ChatAnswerResponse(
        question=payload.question.strip(),
        answer=llm_result["content"],
        grounded=True,
        model=llm_result["model"],
        sources=sources,
    )
