from typing import Any, List, Optional

from app.services.sarvam_client import (
    safe_identifier,
    sarvam_request,
    sarvam_request_bytes,
)


# --- Instant Voice Cloning ---
async def list_cloned_voices() -> Any:
    return await sarvam_request(
        "GET",
        "/voices",
        service_label="Sarvam Voice Cloning API",
    )


async def create_cloned_voice(
    audio_bytes: bytes,
    filename: str,
    content_type: str,
    *,
    name: str,
    language: str,
    style: Optional[str] = None,
    gender: Optional[str] = None,
    remove_background_noise: bool = True,
) -> Any:
    form_data: dict[str, str] = {
        "name": name.strip()[:100],
        "language": language.strip(),
        "remove_background_noise": "true" if remove_background_noise else "false",
    }
    if style:
        form_data["style"] = style.strip()
    if gender:
        form_data["gender"] = gender.strip()

    files = {"file": (filename, audio_bytes, content_type)}
    return await sarvam_request(
        "POST",
        "/voices/create",
        service_label="Sarvam Voice Cloning API",
        data=form_data,
        files=files,
    )


async def delete_cloned_voice(voice_id: str) -> Any:
    clean_id = safe_identifier(voice_id, "voice_id")
    return await sarvam_request(
        "DELETE",
        f"/voices/delete/{clean_id}",
        service_label="Sarvam Voice Cloning API",
        expected_statuses=(200, 204),
    )


async def clone_speech_with_voice_id(
    voice_id: str,
    text: str,
    *,
    language_code: Optional[str] = None,
    speech_sample_rate: Optional[int] = 22050,
) -> tuple[bytes, str]:
    clean_id = safe_identifier(voice_id, "voice_id")
    form_data: dict[str, str] = {
        "voice_id": clean_id,
        "text": text.strip(),
    }
    if language_code:
        form_data["language_code"] = language_code.strip()
    if speech_sample_rate:
        form_data["speech_sample_rate"] = str(speech_sample_rate)

    return await sarvam_request_bytes(
        "POST",
        "/voices/clone",
        service_label="Sarvam Voice Cloning API",
        data=form_data,
    )


async def clone_speech_with_reference_audio(
    audio_bytes: bytes,
    filename: str,
    content_type: str,
    text: str,
    *,
    language_code: Optional[str] = None,
    speech_sample_rate: Optional[int] = 22050,
) -> tuple[bytes, str]:
    form_data: dict[str, str] = {"text": text.strip()}
    if language_code:
        form_data["language_code"] = language_code.strip()
    if speech_sample_rate:
        form_data["speech_sample_rate"] = str(speech_sample_rate)

    files = {"ref_audio": (filename, audio_bytes, content_type)}
    return await sarvam_request_bytes(
        "POST",
        "/voices/clone",
        service_label="Sarvam Voice Cloning API",
        data=form_data,
        files=files,
    )


# --- Content Studio Dubbing ---
async def create_dubbing_job(
    *,
    target_language_codes: List[str],
    source_language_code: Optional[str] = None,
    num_speakers: Optional[int] = None,
    export_options: Optional[List[str]] = None,
    editor_flow: bool = False,
) -> Any:
    body: dict[str, Any] = {
        "target_language_codes": target_language_codes,
        "editor_flow": editor_flow,
    }
    if source_language_code:
        body["source_language_code"] = source_language_code
    if num_speakers is not None:
        body["num_speakers"] = num_speakers
    if export_options is not None:
        body["export_options"] = export_options

    return await sarvam_request(
        "POST",
        "/dubbing/jobs",
        service_label="Sarvam Content Studio Dubbing API",
        json_body=body,
    )


async def get_dubbing_live_status(job_id: str) -> Any:
    clean_id = safe_identifier(job_id, "job_id")
    return await sarvam_request(
        "GET",
        f"/dubbing/jobs/{clean_id}/live-status",
        service_label="Sarvam Content Studio Dubbing API",
    )


async def get_dubbing_export_status(job_id: str, limit: int = 10) -> Any:
    clean_id = safe_identifier(job_id, "job_id")
    safe_limit = max(1, min(limit, 100))
    return await sarvam_request(
        "GET",
        f"/dubbing/jobs/{clean_id}/export-status",
        service_label="Sarvam Content Studio Dubbing API",
        params={"limit": safe_limit},
    )
