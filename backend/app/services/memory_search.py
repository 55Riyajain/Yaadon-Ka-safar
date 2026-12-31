import re
from typing import List, Tuple

from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.models.family import FamilyMember
from app.models.memory import Memory

STOP_WORDS = {
    "what", "when", "where", "which", "who", "whom", "whose", "why", "how",
    "tell", "about", "did", "does", "was", "were", "the", "and", "for", "with",
    "from", "that", "this", "have", "has", "had", "our", "your", "their", "she",
    "his", "her", "can", "you", "say", "said", "please", "any", "into", "kya",
    "kab", "kahan", "kaun", "kaise", "hai", "tha", "thi", "the", "ke", "ki",
    "ka", "ko", "se", "mein", "aur", "par",
}


def extract_keywords(question: str) -> List[str]:
    tokens = re.findall(r"[\w\u0900-\u097F]+", question.lower())
    keywords = [t for t in tokens if len(t) >= 2 and t not in STOP_WORDS]
    return list(dict.fromkeys(keywords))[:10]


def search_relevant_memories(
    db: Session,
    family_id: str,
    question: str,
    family_member_id: str | None = None,
    limit: int = 5,
) -> List[Tuple[Memory, int]]:
    """Retrieve and rank family memories matching a user's question safely via ORM."""
    keywords = extract_keywords(question)
    if not keywords:
        return []

    query = (
        db.query(Memory)
        .options(joinedload(Memory.family_member))
        .outerjoin(FamilyMember, Memory.family_member_id == FamilyMember.id)
        .filter(Memory.family_id == family_id)
    )

    if family_member_id:
        query = query.filter(Memory.family_member_id == family_member_id)

    conditions = []
    for kw in keywords:
        pattern = f"%{kw}%"
        conditions.extend([
            Memory.title.ilike(pattern),
            Memory.description.ilike(pattern),
            Memory.transcript.ilike(pattern),
            Memory.generated_story.ilike(pattern),
            Memory.location.ilike(pattern),
            Memory.category.ilike(pattern),
            Memory.ai_category.ilike(pattern),
            Memory.ai_tags.ilike(pattern),
            FamilyMember.name.ilike(pattern),
            FamilyMember.relation.ilike(pattern),
        ])

    candidates = query.filter(or_(*conditions)).all()
    normalized_question = " ".join(question.lower().split())

    scored: List[Tuple[Memory, int]] = []
    for mem in candidates:
        title_text = (mem.title or "").lower()
        meta_text = " ".join([
            mem.category or "",
            mem.ai_category or "",
            mem.ai_tags or "",
            mem.location or "",
            mem.family_member.name if mem.family_member else "",
            mem.family_member.relation if mem.family_member else "",
        ]).lower()
        body_text = " ".join([
            mem.description or "",
            mem.transcript or "",
            mem.generated_story or "",
        ]).lower()

        score = 0
        if len(normalized_question) >= 6 and (
            normalized_question in title_text or normalized_question in body_text
        ):
            score += 6

        for kw in keywords:
            if kw in title_text:
                score += 4
            if kw in meta_text:
                score += 3
            if kw in body_text:
                score += min(body_text.count(kw), 3) + 1
        if score > 0:
            scored.append((mem, score))

    scored.sort(key=lambda pair: (pair[1], pair[0].memory_date), reverse=True)
    return scored[:limit]
