import os
import uuid
from typing import Tuple

import httpx
from fastapi import HTTPException, UploadFile, status

from app.utils.config import get_settings


# ---------------- AUDIO FILE VALIDATION ----------------

ALLOWED_AUDIO_EXTENSIONS = {
    ".wav", ".mp3", ".m4a", ".ogg", ".webm", ".flac"
}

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


# ---------------- GENERAL MEDIA VALIDATION ----------------

ALLOWED_MEDIA_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".webp", ".gif",
    ".pdf",
    ".mp4", ".mov", ".webm"
}

ALLOWED_MEDIA_MIME_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "application/pdf",
    "video/mp4",
    "video/quicktime",
    "video/webm",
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


async def validate_audio_upload(
    upload: UploadFile
) -> Tuple[bytes, str, str]:

    settings = get_settings()

    original_name = upload.filename or "recording.webm"
    _, ext = os.path.splitext(original_name.lower())

    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported audio format: {ext}",
        )

    raw_mime = (
        upload.content_type or "audio/webm"
    ).split(";")[0].strip().lower()

    if raw_mime not in ALLOWED_AUDIO_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported audio MIME type: {raw_mime}",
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
            detail="Audio file exceeds the upload limit.",
        )

    return data, ext, raw_mime


async def validate_media_upload(
    upload: UploadFile
) -> Tuple[bytes, str, str]:

    settings = get_settings()

    original_name = upload.filename or "upload"
    _, ext = os.path.splitext(original_name.lower())

    if ext not in ALLOWED_MEDIA_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Allowed: JPG, PNG, WEBP, GIF, PDF, MP4, MOV and WEBM.",
        )

    raw_mime = (
        upload.content_type or ""
    ).split(";")[0].strip().lower()

    if raw_mime not in ALLOWED_MEDIA_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported media MIME type: {raw_mime}",
        )

    data = await upload.read()

    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    max_size = getattr(
        settings,
        "max_media_bytes",
        settings.MAX_MEDIA_UPLOAD_MB * 1024 * 1024
    )

    if len(data) > max_size:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Uploaded media file exceeds the upload limit.",
        )

    return data, ext, raw_mime


# ---------------- STORAGE PATH ----------------

def build_storage_path(
    family_id: str,
    folder: str,
    ext: str
) -> str:

    safe_ext = ext.lower()

    if safe_ext not in (
        ALLOWED_AUDIO_EXTENSIONS | ALLOWED_MEDIA_EXTENSIONS
    ):
        safe_ext = ".bin"

    safe_folder = "".join(
        character for character in folder
        if character.isalnum() or character in ("-", "_")
    )

    safe_family_id = "".join(
        character for character in str(family_id)
        if character.isalnum() or character in ("-", "_")
    )

    return (
        f"{safe_family_id}/"
        f"{safe_folder}/"
        f"{uuid.uuid4().hex}{safe_ext}"
    )


# ---------------- UPLOAD TO SUPABASE ----------------

async def upload_audio_bytes(
    storage_path: str,
    data: bytes,
    content_type: str
) -> str:

    settings = get_settings()

    base = settings.SUPABASE_URL.rstrip("/")
    bucket = settings.SUPABASE_STORAGE_BUCKET

    url = (
        f"{base}/storage/v1/object/"
        f"{bucket}/{storage_path}"
    )

    headers = _storage_headers(content_type)
    headers["x-upsert"] = "true"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                url,
                headers=headers,
                content=data
            )

    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach Supabase Storage.",
        )

    if resp.status_code not in (200, 201):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Supabase upload failed: {resp.text}",
        )

    return await get_audio_url(storage_path)


# ---------------- GET FILE URL ----------------

async def get_audio_url(
    storage_path: str | None
) -> str | None:

    if not storage_path:
        return None

    settings = get_settings()

    base = settings.SUPABASE_URL.rstrip("/")
    bucket = settings.SUPABASE_STORAGE_BUCKET

    if settings.SUPABASE_STORAGE_PUBLIC:
        return (
            f"{base}/storage/v1/object/public/"
            f"{bucket}/{storage_path}"
        )

    sign_url = (
        f"{base}/storage/v1/object/sign/"
        f"{bucket}/{storage_path}"
    )

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                sign_url,
                headers=_storage_headers("application/json"),
                json={
                    "expiresIn":
                    settings.SUPABASE_SIGNED_URL_EXPIRE_SECONDS
                },
            )

        if resp.status_code == 200:
            signed_path = resp.json().get("signedURL")

            if signed_path:
                if signed_path.startswith("http"):
                    return signed_path

                return f"{base}/storage/v1{signed_path}"

    except httpx.RequestError:
        pass

    return None


# ---------------- DOWNLOAD FILE ----------------

async def download_audio_bytes(
    storage_path: str
) -> bytes:

    settings = get_settings()

    base = settings.SUPABASE_URL.rstrip("/")
    bucket = settings.SUPABASE_STORAGE_BUCKET

    url = (
        f"{base}/storage/v1/object/"
        f"{bucket}/{storage_path}"
    )

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(
                url,
                headers=_storage_headers()
            )

    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach Supabase Storage to read file.",
        )

    if resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found in Supabase Storage.",
        )

    return resp.content


# ---------------- DELETE FILE ----------------

async def delete_audio_file(
    storage_path: str | None
) -> None:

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