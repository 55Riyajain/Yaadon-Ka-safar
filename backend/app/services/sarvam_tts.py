import base64
from typing import Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.services.sarvam_client import sarvam_request
from app.utils.config import get_settings

SUPPORTED_TTS_LANGUAGES = {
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
}


async def synthesize_narration(
    text: str,
    language_code: str = "hi-IN",
    speaker: str | None = None,
    *,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Tuple[bytes, str, str]:
    """Generate narrated WAV audio using Sarvam Bulbul Text-to-Speech API."""
    settings = get_settings()
    cleaned = text.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Text is required to generate narrated audio.",
        )

    cleaned = cleaned[:2000]
    target_lang = language_code if language_code in SUPPORTED_TTS_LANGUAGES else "hi-IN"

    default_speaker = (
        settings.SARVAM_TTS_SPEAKER_HI
        if target_lang == "hi-IN"
        else settings.SARVAM_TTS_SPEAKER_EN
    )
    chosen_speaker = (speaker or default_speaker).strip()

    body = {
        "text": cleaned,
        "target_language_code": target_lang,
        "model": settings.SARVAM_TTS_MODEL,
        "speaker": chosen_speaker,
        "pace": 0.95,
    }

    payload = await sarvam_request(
        "POST",
        "/text-to-speech",
        service_label="Sarvam Bulbul Text-to-Speech API",
        service_key="bulbul",
        model_name=settings.SARVAM_TTS_MODEL,
        json_body=body,
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
        input_chars=len(cleaned),
    )

    audios = payload.get("audios") if isinstance(payload, dict) else []
    audio_b64 = audios[0] if audios else (payload.get("audio") if isinstance(payload, dict) else None)

    if not isinstance(audio_b64, str) or not audio_b64:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Sarvam TTS returned no audio data.",
        )

    try:
        wav_bytes = base64.b64decode(audio_b64)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Invalid base64 audio received from Sarvam TTS.",
        )

    return wav_bytes, "audio/wav", chosen_speaker
