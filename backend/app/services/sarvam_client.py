import asyncio
import ipaddress
import random
import re
import time
from pathlib import PurePosixPath
from typing import Any, Dict, Optional
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.utils.config import get_settings

_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9._:-]{1,128}$")
_RETRYABLE_STATUSES = {429, 502, 503, 504}
_MAX_RETRIES = 2

_ALLOWED_UPLOAD_HOST_SUFFIXES = (
    ".sarvam.ai",
    ".blob.core.windows.net",
    ".amazonaws.com",
    ".storage.googleapis.com",
)


def require_sarvam_api_key() -> str:
    settings = get_settings()
    if not settings.SARVAM_API_KEY or not settings.SARVAM_API_KEY.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SARVAM_API_KEY is not configured on the server.",
        )
    return settings.SARVAM_API_KEY.strip()


def require_voice_agents_config() -> tuple[str, str, str, str]:
    settings = get_settings()
    missing = []
    if not settings.SARVAM_VOICE_AGENTS_API_KEY.strip():
        missing.append("SARVAM_VOICE_AGENTS_API_KEY")
    if not settings.SARVAM_ORG_ID.strip():
        missing.append("SARVAM_ORG_ID")
    if not settings.SARVAM_WORKSPACE_ID.strip():
        missing.append("SARVAM_WORKSPACE_ID")
    if missing:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Voice Agents configuration missing on server: {', '.join(missing)}.",
        )
    return (
        settings.SARVAM_APPS_BASE_URL.rstrip("/"),
        settings.SARVAM_VOICE_AGENTS_API_KEY.strip(),
        safe_identifier(settings.SARVAM_ORG_ID.strip(), "org_id"),
        safe_identifier(settings.SARVAM_WORKSPACE_ID.strip(), "workspace_id"),
    )


def safe_identifier(value: str, label: str = "identifier") -> str:
    cleaned = (value or "").strip()
    if not _SAFE_ID_RE.match(cleaned) or ".." in cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {label}.",
        )
    return cleaned


def safe_filename(raw_name: Optional[str], default: str = "upload.bin") -> str:
    if not raw_name:
        return default
    name = PurePosixPath(raw_name.replace("\\", "/")).name.strip()
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", name)
    return cleaned[:120] or default


async def read_validated_upload(
    file: UploadFile,
    max_mb: int,
    allowed_extensions: set[str],
    label: str = "file",
) -> tuple[bytes, str, str]:
    filename = safe_filename(file.filename, f"{label}.bin")
    ext = PurePosixPath(filename).suffix.lower()
    if allowed_extensions and ext not in allowed_extensions:
        allowed_list = ", ".join(sorted(allowed_extensions))
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported {label} format '{ext or 'unknown'}'. Allowed: {allowed_list}.",
        )

    max_bytes = max_mb * 1024 * 1024
    data = await file.read(max_bytes + 1)
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Uploaded {label} is empty.",
        )
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded {label} exceeds {max_mb} MB limit.",
        )

    content_type = (file.content_type or "application/octet-stream").split(";")[0].strip()
    return data, filename, content_type


def validate_upload_target_url(url: str) -> str:
    """Restrict server-side PUT uploads strictly to HTTPS trusted cloud hosts."""
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Upstream returned an invalid upload URL.",
        )

    host = parsed.hostname.lower()
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Upstream returned a disallowed upload host.",
            )
    except ValueError:
        pass

    if host in {"localhost", "metadata.google.internal"}:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Upstream returned a disallowed upload host.",
        )

    if host != "api.sarvam.ai" and not any(host.endswith(sfx) for sfx in _ALLOWED_UPLOAD_HOST_SUFFIXES):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Upstream upload host is not in the trusted allowlist.",
        )

    return url


def _extract_error_detail(response: httpx.Response, service_label: str) -> str:
    try:
        body = response.json()
        if isinstance(body, dict):
            err = body.get("error") or body.get("detail") or body.get("message")
            if isinstance(err, dict):
                msg = err.get("message") or err.get("detail")
                if isinstance(msg, str) and msg.strip():
                    return f"{service_label} failed (HTTP {response.status_code}): {msg.strip()[:240]}"
            elif isinstance(err, str) and err.strip():
                return f"{service_label} failed (HTTP {response.status_code}): {err.strip()[:240]}"
    except Exception:
        pass
    return f"{service_label} failed (HTTP {response.status_code})."


def log_sarvam_usage(
    db: Optional[Session],
    *,
    service: str,
    operation: str,
    model: Optional[str] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
    status_code: Optional[int] = None,
    latency_ms: Optional[int] = None,
    input_chars: Optional[int] = None,
    success: bool = False,
    error_summary: Optional[str] = None,
) -> None:
    """Persist non-sensitive usage metrics without ever failing the parent request."""
    if db is None:
        return
    try:
        from app.models.sarvam import SarvamUsageLog

        entry = SarvamUsageLog(
            service=service[:60],
            model=model[:100] if model else None,
            operation=operation[:120],
            user_id=user_id,
            family_id=family_id,
            memory_id=memory_id,
            status_code=status_code,
            latency_ms=latency_ms,
            input_chars=input_chars,
            success=success,
            error_summary=error_summary[:280] if error_summary else None,
        )
        db.add(entry)
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass


async def _send_with_retry(
    method: str,
    url: str,
    *,
    headers: Dict[str, str],
    timeout: float,
    json_body: Optional[Dict[str, Any]] = None,
    data: Optional[Dict[str, Any]] = None,
    files: Optional[Dict[str, Any]] = None,
    params: Optional[Dict[str, Any]] = None,
    service_label: str = "Sarvam API",
) -> tuple[httpx.Response, int]:
    """Perform HTTP request with bounded exponential backoff on transient failures."""
    started = time.monotonic()
    last_exc: Optional[Exception] = None

    for attempt in range(_MAX_RETRIES + 1):
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.request(
                    method=method.upper(),
                    url=url,
                    headers=headers,
                    json=json_body,
                    data=data,
                    files=files,
                    params=params,
                )
            if response.status_code not in _RETRYABLE_STATUSES or attempt == _MAX_RETRIES:
                latency_ms = int((time.monotonic() - started) * 1000)
                return response, latency_ms
        except httpx.RequestError as exc:
            last_exc = exc
            if attempt == _MAX_RETRIES:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Unable to reach {service_label}.",
                ) from exc

        await asyncio.sleep((0.4 * (2 ** attempt)) + random.uniform(0.05, 0.2))

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"Unable to reach {service_label}.",
    ) from last_exc


async def sarvam_request(
    method: str,
    path: str,
    *,
    service_label: str = "Sarvam API",
    service_key: Optional[str] = None,
    model_name: Optional[str] = None,
    base_url: Optional[str] = None,
    auth_header: Optional[Dict[str, str]] = None,
    json_body: Optional[Dict[str, Any]] = None,
    data: Optional[Dict[str, Any]] = None,
    files: Optional[Dict[str, Any]] = None,
    params: Optional[Dict[str, Any]] = None,
    expected_statuses: tuple[int, ...] = (200, 201, 202, 204),
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
    input_chars: Optional[int] = None,
) -> Any:
    settings = get_settings()
    root = (base_url or settings.SARVAM_BASE_URL).rstrip("/")
    rel = path if path.startswith("/") else f"/{path}"
    url = f"{root}{rel}"

    headers: Dict[str, str] = {}
    if auth_header is not None:
        headers.update(auth_header)
    else:
        headers["api-subscription-key"] = require_sarvam_api_key()

    if json_body is not None:
        headers.setdefault("Content-Type", "application/json")

    metric_service = service_key or service_label.lower().replace(" ", "_")[:60]

    try:
        response, latency_ms = await _send_with_retry(
            method,
            url,
            headers=headers,
            timeout=settings.SARVAM_TIMEOUT_SECONDS,
            json_body=json_body,
            data=data,
            files=files,
            params=params,
            service_label=service_label,
        )
    except HTTPException as exc:
        log_sarvam_usage(
            db,
            service=metric_service,
            model=model_name,
            operation=f"{method.upper()} {rel}",
            user_id=user_id,
            family_id=family_id,
            memory_id=memory_id,
            status_code=exc.status_code,
            input_chars=input_chars,
            success=False,
            error_summary=str(exc.detail),
        )
        raise

    if response.status_code not in expected_statuses:
        detail = _extract_error_detail(response, service_label)
        log_sarvam_usage(
            db,
            service=metric_service,
            model=model_name,
            operation=f"{method.upper()} {rel}",
            user_id=user_id,
            family_id=family_id,
            memory_id=memory_id,
            status_code=response.status_code,
            latency_ms=latency_ms,
            input_chars=input_chars,
            success=False,
            error_summary=detail,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=detail,
        )

    log_sarvam_usage(
        db,
        service=metric_service,
        model=model_name,
        operation=f"{method.upper()} {rel}",
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
        status_code=response.status_code,
        latency_ms=latency_ms,
        input_chars=input_chars,
        success=True,
    )

    if response.status_code == 204 or not response.content:
        return {}

    content_type = response.headers.get("content-type", "")
    if "application/json" in content_type:
        return response.json()
    return {"raw_text": response.text}


async def sarvam_request_bytes(
    method: str,
    path: str,
    *,
    service_label: str = "Sarvam API",
    service_key: Optional[str] = None,
    model_name: Optional[str] = None,
    json_body: Optional[Dict[str, Any]] = None,
    data: Optional[Dict[str, Any]] = None,
    files: Optional[Dict[str, Any]] = None,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
    family_id: Optional[str] = None,
    memory_id: Optional[str] = None,
    input_chars: Optional[int] = None,
) -> tuple[bytes, str]:
    settings = get_settings()
    rel = path if path.startswith("/") else f"/{path}"
    url = f"{settings.SARVAM_BASE_URL.rstrip('/')}{rel}"
    headers = {"api-subscription-key": require_sarvam_api_key()}
    metric_service = service_key or service_label.lower().replace(" ", "_")[:60]

    try:
        response, latency_ms = await _send_with_retry(
            method,
            url,
            headers=headers,
            timeout=settings.SARVAM_TIMEOUT_SECONDS,
            json_body=json_body,
            data=data,
            files=files,
            service_label=service_label,
        )
    except HTTPException as exc:
        log_sarvam_usage(
            db,
            service=metric_service,
            model=model_name,
            operation=f"{method.upper()} {rel}",
            user_id=user_id,
            family_id=family_id,
            memory_id=memory_id,
            status_code=exc.status_code,
            input_chars=input_chars,
            success=False,
            error_summary=str(exc.detail),
        )
        raise

    if response.status_code not in (200, 201):
        detail = _extract_error_detail(response, service_label)
        log_sarvam_usage(
            db,
            service=metric_service,
            model=model_name,
            operation=f"{method.upper()} {rel}",
            user_id=user_id,
            family_id=family_id,
            memory_id=memory_id,
            status_code=response.status_code,
            latency_ms=latency_ms,
            input_chars=input_chars,
            success=False,
            error_summary=detail,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=detail,
        )

    log_sarvam_usage(
        db,
        service=metric_service,
        model=model_name,
        operation=f"{method.upper()} {rel}",
        user_id=user_id,
        family_id=family_id,
        memory_id=memory_id,
        status_code=response.status_code,
        latency_ms=latency_ms,
        input_chars=input_chars,
        success=True,
    )

    content_type = response.headers.get("content-type", "application/octet-stream").split(";")[0]
    return response.content, content_type
