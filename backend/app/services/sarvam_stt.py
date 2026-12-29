from typing import Dict, Optional

from sqlalchemy.orm import Session

from app.services.sarvam_client import sarvam_request
from app.utils.config import get_settings

SUPPORTED_STT_LANGUAGES = {
    "hi-IN",
    "en-IN",
    "bn-IN",
    "ta-IN",
    "te-IN",
    "mr-IN",
    "gu-IN",
    "kn-IN",
    "ml-IN",
    "pa-IN",
    "od-IN",
    "as-IN",
    "ur-IN",
    "unknown",
}


async def transcribe_audio(
    audio_bytes: bytes,
    filename: str,
    content_type: str,
    language_code: str = "hi-IN",
    mode: str = "transcribe",
    *,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Dict[str, str]:
    """Transcribe family voice audio using Sarvam Saaras Speech-to-Text API."""
    settings = get_settings()
    lang = language_code if language_code in SUPPORTED_STT_LANGUAGES else "unknown"
    allowed_modes = {"transcribe", "translate", "verbatim", "translit", "codemix"}
    safe_mode = mode if mode in allowed_modes else "transcribe"

    form_data = {
        "model": settings.SARVAM_STT_MODEL,
        "mode": safe_mode,
    }
    if lang != "unknown":
        form_data["language_code"] = lang

    files = {"file": (filename, audio_bytes, content_type)}

    payload = await sarvam_request(
        "POST",
        "/speech-to-text",
        service_label="Sarvam Saaras Speech-to-Text API",
        service_key="saaras",
        model_name=settings.SARVAM_STT_MODEL,
        data=form_data,
        files=files,
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
        input_chars=len(audio_bytes),
    )

    transcript = payload.get("transcript") if isinstance(payload, dict) else ""
    if not isinstance(transcript, str):
        transcript = ""

    return {
        "transcript": transcript.strip(),
        "language_code": (payload.get("language_code") if isinstance(payload, dict) else None) or lang,
        "model": settings.SARVAM_STT_MODEL,
    }
