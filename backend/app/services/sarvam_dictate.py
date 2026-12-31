from typing import Any, Optional

from app.services.sarvam_client import sarvam_request
from app.utils.config import get_settings


async def dictate_audio_clip(
    audio_bytes: bytes,
    filename: str,
    content_type: str,
    *,
    language_code: Optional[str] = "auto",
    mode: Optional[str] = None,
    vocabulary: Optional[str] = None,
    context: Optional[str] = None,
    style: Optional[str] = None,
    output_rules: Optional[str] = None,
) -> Any:
    """Convert short spoken audio clips (<= 30s) into clean formatted text via Sarvam Dictate."""
    settings = get_settings()
    form_data: dict[str, str] = {}
    if language_code:
        form_data["language_code"] = language_code.strip()
    if settings.SARVAM_DICTATE_MODEL.strip():
        form_data["model"] = settings.SARVAM_DICTATE_MODEL.strip()
    if mode:
        form_data["mode"] = mode.strip()
    if vocabulary:
        form_data["vocabulary"] = vocabulary
    if context:
        form_data["context"] = context
    if style:
        form_data["style"] = style
    if output_rules:
        form_data["output_rules"] = output_rules

    files = {"file": (filename, audio_bytes, content_type)}
    return await sarvam_request(
        "POST",
        "/v2/dictate",
        service_label="Sarvam Dictate API",
        data=form_data,
        files=files,
    )
