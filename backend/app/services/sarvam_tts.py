import base64
from typing import Tuple

import httpx
from fastapi import HTTPException, status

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
) -> Tuple[bytes, str, str]:
    """Generate narrated WAV audio using Sarvam Bulbul Text-to-Speech API."""
    settings = get_settings()
    if not settings.SARVAM_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SARVAM_API_KEY is not configured on the server.",
        )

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

    url = f"{settings.SARVAM_BASE_URL.rstrip('/')}/text-to-speech"
    headers = {
        "api-subscription-key": settings.SARVAM_API_KEY,
        "Content-Type": "application/json",
    }
    body = {
        "text": cleaned,
        "target_language_code": target_lang,
        "model": settings.SARVAM_TTS_MODEL,
        "speaker": chosen_speaker,
        "pace": 0.95,
    }

    try:
        async with httpx.AsyncClient(timeout=settings.SARVAM_TIMEOUT_SECONDS) as client:
            response = await client.post(url, headers=headers, json=body)
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach Sarvam Text-to-Speech API.",
        )

    if response.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Sarvam Text-to-Speech failed (HTTP {response.status_code}).",
        )

    payload = response.json()
    audios = payload.get("audios") or []
    audio_b64 = audios[0] if audios else payload.get("audio")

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
