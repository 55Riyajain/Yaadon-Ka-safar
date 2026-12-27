import os
import uuid
from typing import Tuple

import httpx
from fastapi import HTTPException, UploadFile, status

from app.utils.config import get_settings

ALLOWED_AUDIO_EXTENSIONS = {".wav", ".mp3", ".m4a", ".ogg", ".webm", ".flac"}
ALLOWED_AUDIO_MIME_TYPES = {
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/x-m4a",
    "audio/m4a",
    "audio/ogg",
    "audio/webm",
    "audio/flac",
}


def _storage_headers(content_type: str | None = None) -> dict:
    settings = get_settings()
    headers = {
        "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
        "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
    }
    if content_type:
        headers["Content-Type"] = content_type
    return headers


async def validate_audio_upload(upload: UploadFile) -> Tuple[bytes, str, str]:
    settings = get_settings()
    original_name = upload.filename or "recording.webm"
    _, ext = os.path.splitext(original_name.lower())

    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported audio format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_AUDIO_EXTENSIONS))}",
        )

    raw_mime = (upload.content_type or "audio/webm").split(";")[0].strip().lower()
    if raw_mime not in ALLOWED_AUDIO_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported audio MIME type '{raw_mime}'.",
        )

    data = await upload.read()
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio file is empty.",
        )

    if len(data) > settings.max_audio_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Audio file exceeds the {settings.MAX_AUDIO_UPLOAD_MB} MB limit.",
        )

    return data, ext, raw_mime


def build_storage_path(family_id: str, folder: str, ext: str) -> str:
    safe_folder = "narrated" if folder == "narrated" else "original"
    safe_ext = ext if ext in ALLOWED_AUDIO_EXTENSIONS else ".wav"
    return f"{family_id}/{safe_folder}/{uuid.uuid4().hex}{safe_ext}"


async def upload_audio_bytes(storage_path: str, data: bytes, content_type: str) -> str:
    settings = get_settings()
    base = settings.SUPABASE_URL.rstrip("/")
    bucket = settings.SUPABASE_STORAGE_BUCKET
    url = f"{base}/storage/v1/object/{bucket}/{storage_path}"

    headers = _storage_headers(content_type)
    headers["x-upsert"] = "true"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, headers=headers, content=data)
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach Supabase Storage.",
        )

    if resp.status_code not in (200, 201):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to upload audio file to Supabase Storage.",
        )

    return await get_audio_url(storage_path)


async def get_audio_url(storage_path: str | None) -> str | None:
    if not storage_path:
        return None

    settings = get_settings()
    base = settings.SUPABASE_URL.rstrip("/")
    bucket = settings.SUPABASE_STORAGE_BUCKET

    if settings.SUPABASE_STORAGE_PUBLIC:
        return f"{base}/storage/v1/object/public/{bucket}/{storage_path}"

    sign_url = f"{base}/storage/v1/object/sign/{bucket}/{storage_path}"
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                sign_url,
                headers=_storage_headers("application/json"),
                json={"expiresIn": settings.SUPABASE_SIGNED_URL_EXPIRE_SECONDS},
            )
        if resp.status_code == 200:
            signed_path = resp.json().get("signedURL")
            if signed_path:
                return f"{base}/storage/v1{signed_path}"
    except httpx.RequestError:
        pass

    return None


async def download_audio_bytes(storage_path: str) -> bytes:
    settings = get_settings()
    base = settings.SUPABASE_URL.rstrip("/")
    bucket = settings.SUPABASE_STORAGE_BUCKET
    url = f"{base}/storage/v1/object/{bucket}/{storage_path}"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(url, headers=_storage_headers())
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach Supabase Storage to read audio.",
        )

    if resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Audio file not found in Supabase Storage.",
        )

    return resp.content


async def delete_audio_file(storage_path: str | None) -> None:
    if not storage_path:
        return

    settings = get_settings()
    base = settings.SUPABASE_URL.rstrip("/")
    bucket = settings.SUPABASE_STORAGE_BUCKET
    url = f"{base}/storage/v1/object/{bucket}"

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            await client.request(
                "DELETE",
                url,
                headers=_storage_headers("application/json"),
                json={"prefixes": [storage_path]},
            )
    except httpx.RequestError:
        pass
