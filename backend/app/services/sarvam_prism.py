from typing import Any, Dict, Optional, Union

from sqlalchemy.orm import Session

from app.services.sarvam_client import sarvam_request
from app.utils.config import get_settings


async def evaluate_decisions(
    state: Union[str, Dict[str, Any]],
    questions: Dict[str, Dict[str, Any]],
    model: Optional[str] = None,
    *,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Any:
    """Run calibrated noul/choice/score decisions via Sarvam Prism (POST /v2/systemone)."""
    settings = get_settings()
    chosen_model = (model or settings.SARVAM_PRISM_MODEL).strip()
    body = {
        "model": chosen_model,
        "state": state,
        "questions": questions,
    }
    return await sarvam_request(
        "POST",
        "/v2/systemone",
        service_label="Sarvam Prism Decisions API",
        service_key="sarvam_prism",
        model_name=chosen_model,
        json_body=body,
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
        input_chars=len(str(state)),
    )


async def classify_family_memory(
    text: str,
    *,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Any:
    """Classify a family memory, flag sensitive content, and suggest archival review via Sarvam Prism."""
    questions = {
        "category": {
            "type": "choice",
            "instructions": "Select the single best category for this family memory.",
            "criteria": {
                "childhood": "Early life, school days, or growing-up stories.",
                "recipes": "Food, cooking traditions, ingredients, or family kitchen stories.",
                "traditions": "Festivals, rituals, customs, or cultural celebrations.",
                "journeys": "Travel, relocation, trains, visits, or memorable trips.",
                "letters": "Written letters, notes, poems, or heirloom messages.",
                "milestones": "Weddings, births, achievements, reunions, or major life events.",
            },
        },
        "sensitivity": {
            "type": "choice",
            "instructions": "Assess how sensitive or private this memory is for family sharing.",
            "criteria": {
                "normal": "Safe for all family members including younger children.",
                "sensitive": "Contains grief, illness, finances, legal details, or private matters.",
                "review": "Potentially harmful, abusive, or inappropriate content requiring review before sharing.",
            },
        },
        "has_audio_worthy_story": {
            "type": "noul",
            "instructions": "Does this text contain a meaningful personal or family story worth narrating aloud?",
        },
        "contains_historical_detail": {
            "type": "noul",
            "instructions": "Does this memory mention specific places, years, dates, names, or traditions?",
        },
    }
    return await evaluate_decisions(
        state=text,
        questions=questions,
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
    )
