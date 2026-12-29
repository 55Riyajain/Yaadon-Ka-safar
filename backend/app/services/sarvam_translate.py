from typing import Any, List, Optional

import httpx
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.services.sarvam_client import (
    safe_identifier,
    sarvam_request,
    validate_upload_target_url,
)
from app.utils.config import get_settings


async def translate_text(
    text: str,
    *,
    source_language_code: str = "auto",
    target_language_code: str = "en-IN",
    model: str = "mayura:v1",
    mode: Optional[str] = None,
    output_script: Optional[str] = None,
    numerals_format: Optional[str] = None,
    speaker_gender: Optional[str] = None,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
) -> Any:
    """Translate text using Mayura (mayura:v1) or Sarvam Translate (sarvam-translate:v1)."""
    max_len = 2000 if model == "sarvam-translate:v1" else 1000
    cleaned = text.strip()
    if len(cleaned) > max_len:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Text exceeds {max_len} character limit for model '{model}'.",
        )

    body: dict[str, Any] = {
        "input": cleaned,
        "source_language_code": source_language_code,
        "target_language_code": target_language_code,
        "model": model,
    }
    if mode:
        body["mode"] = "formal" if model == "sarvam-translate:v1" else mode
    if output_script and model == "mayura:v1":
        body["output_script"] = output_script
    if numerals_format:
        body["numerals_format"] = numerals_format
    if speaker_gender:
        body["speaker_gender"] = speaker_gender

    return await sarvam_request(
        "POST",
        "/translate",
        service_label="Sarvam Translate API",
        service_key="mayura_translate",
        model_name=model,
        json_body=body,
        db=db,
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
        input_chars=len(cleaned),
    )


async def create_and_start_document_translation(
    file_bytes: bytes,
    filename: str,
    content_type: str,
    *,
    source_language_code: str,
    target_language_codes: List[str],
    job_name: Optional[str] = None,
    genre: Optional[str] = None,
    use_native_numerals: Optional[bool] = None,
) -> Any:
    """Create a Document Translation job, PUT bytes to Sarvam's signed upload URL, and start it."""
    settings = get_settings()
    body: dict[str, Any] = {
        "source_language_code": source_language_code,
        "target_language_codes": target_language_codes,
        "original_filename": filename,
    }
    if job_name:
        body["job_name"] = job_name.strip()[:120]
    if genre:
        body["genre"] = genre.strip()
    if use_native_numerals is not None:
        body["use_native_numerals"] = use_native_numerals

    job = await sarvam_request(
        "POST",
        "/translate/document/jobs",
        service_label="Sarvam Document Translation API",
        json_body=body,
    )
    job_id = safe_identifier(str(job.get("job_id") or ""), "job_id")
    upload_url = job.get("upload_url")
    if not isinstance(upload_url, str) or not upload_url:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Sarvam Document Translation API did not return an upload URL.",
        )

    safe_upload_url = validate_upload_target_url(upload_url)
    put_headers = {
        "Content-Type": content_type,
        "x-ms-blob-type": "BlockBlob",
    }
    try:
        async with httpx.AsyncClient(timeout=settings.SARVAM_TIMEOUT_SECONDS) as client:
            put_res = await client.put(safe_upload_url, headers=put_headers, content=file_bytes)
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to upload document to Sarvam signed storage URL.",
        )

    if put_res.status_code not in (200, 201, 204):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Document upload to Sarvam failed (HTTP {put_res.status_code}).",
        )

    started = await sarvam_request(
        "POST",
        f"/translate/document/jobs/{job_id}/start",
        service_label="Sarvam Document Translation API",
    )
    return {"job": job, "started": started}


async def get_document_translation_status(job_id: str) -> Any:
    clean_id = safe_identifier(job_id, "job_id")
    return await sarvam_request(
        "GET",
        f"/translate/document/jobs/{clean_id}/live-status",
        service_label="Sarvam Document Translation API",
    )


async def export_document_translation(job_id: str, lang: str) -> Any:
    clean_id = safe_identifier(job_id, "job_id")
    clean_lang = safe_identifier(lang, "lang")
    return await sarvam_request(
        "POST",
        f"/translate/document/jobs/{clean_id}/export",
        service_label="Sarvam Document Translation API",
        params={"lang": clean_lang},
    )


async def get_document_translation_export_status(job_id: str) -> Any:
    clean_id = safe_identifier(job_id, "job_id")
    return await sarvam_request(
        "GET",
        f"/translate/document/jobs/{clean_id}/export/status",
        service_label="Sarvam Document Translation API",
    )
