from typing import Dict

import httpx
from fastapi import HTTPException, status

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
) -> Dict[str, str]:
    """Transcribe family voice audio using Sarvam Saaras Speech-to-Text API."""
    settings = get_settings()
    if not settings.SARVAM_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SARVAM_API_KEY is not configured on the server.",
        )

    lang = language_code if language_code in SUPPORTED_STT_LANGUAGES else "unknown"
    allowed_modes = {"transcribe", "translate", "verbatim", "translit", "codemix"}
    safe_mode = mode if mode in allowed_modes else "transcribe"

    url = f"{settings.SARVAM_BASE_URL.rstrip('/')}/speech-to-text"
    headers = {"api-subscription-key": settings.SARVAM_API_KEY}

    form_data = {
        "model": settings.SARVAM_STT_MODEL,
        "mode": safe_mode,
    }
    if lang != "unknown":
        form_data["language_code"] = lang

    files = {
        "file": (filename, audio_bytes, content_type),
    }

    try:
        async with httpx.AsyncClient(timeout=settings.SARVAM_TIMEOUT_SECONDS) as client:
            response = await client.post(url, headers=headers, data=form_data, files=files)
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach Sarvam Speech-to-Text API.",
        )

    if response.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Sarvam Speech-to-Text failed (HTTP {response.status_code}).",
        )

    payload = response.json()
    transcript = payload.get("transcript")
    if not isinstance(transcript, str):
        transcript = ""

    return {
        "transcript": transcript.strip(),
        "language_code": payload.get("language_code") or lang,
        "model": settings.SARVAM_STT_MODEL,
    }
