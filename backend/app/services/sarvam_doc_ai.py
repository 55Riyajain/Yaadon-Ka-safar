from typing import Any, Optional

from fastapi import HTTPException, status

from app.services.sarvam_client import safe_identifier, sarvam_request

ALLOWED_DOC_AI_OPERATIONS = {"parse", "extract", "split", "classify"}


async def submit_doc_ai_job(
    operation: str,
    file_bytes: bytes,
    filename: str,
    content_type: str,
    *,
    language: Optional[str] = "en-IN",
    output_format: Optional[str] = None,
    schema_json: Optional[str] = None,
) -> Any:
    """Submit a Document AI (Sarvam Vision) job: parse, extract, split, or classify."""
    op = operation.strip().lower()
    if op not in ALLOWED_DOC_AI_OPERATIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported Document AI operation '{operation}'.",
        )

    if op == "extract" and not (schema_json and schema_json.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A JSON 'schema' field is required for Document AI extract jobs.",
        )

    form_data: dict[str, str] = {}
    if language:
        form_data["language"] = language.strip()
    if output_format:
        form_data["output_format"] = output_format.strip()
    if schema_json:
        form_data["schema"] = schema_json

    files = {"file": (filename, file_bytes, content_type)}
    return await sarvam_request(
        "POST",
        f"/doc-ai/v1/job/{op}",
        service_label="Sarvam Document AI API",
        data=form_data,
        files=files,
    )


async def get_doc_ai_status(job_id: str) -> Any:
    clean_id = safe_identifier(job_id, "job_id")
    return await sarvam_request(
        "GET",
        f"/doc-ai/v1/job/{clean_id}/status",
        service_label="Sarvam Document AI API",
    )


async def get_doc_ai_results(job_id: str) -> Any:
    clean_id = safe_identifier(job_id, "job_id")
    return await sarvam_request(
        "GET",
        f"/doc-ai/v1/job/{clean_id}/results",
        service_label="Sarvam Document AI API",
    )
