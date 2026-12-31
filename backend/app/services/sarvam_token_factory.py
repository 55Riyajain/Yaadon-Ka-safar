from typing import Any, Dict, List, Optional

from app.services.sarvam_client import safe_identifier, sarvam_request
from app.utils.config import get_settings


async def list_models() -> Any:
    """List available Sarvam 105B and open-weight models via Token Factory."""
    return await sarvam_request(
        "GET",
        "/v2/models",
        service_label="Sarvam Token Factory Models API",
    )


async def get_model(model_id: str) -> Any:
    """Inspect a specific model ID on Sarvam Token Factory."""
    clean_id = safe_identifier(model_id, "model_id")
    return await sarvam_request(
        "GET",
        f"/v2/models/{clean_id}",
        service_label="Sarvam Token Factory Models API",
    )


async def chat_completion(
    messages: List[Dict[str, str]],
    model: Optional[str] = None,
    temperature: float = 0.2,
    max_tokens: int = 700,
) -> Any:
    """Run an OpenAI-compatible chat completion on Sarvam Token Factory (including Sarvam 105B)."""
    settings = get_settings()
    chosen_model = (model or settings.SARVAM_LLM_MODEL).strip()
    body = {
        "model": chosen_model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    return await sarvam_request(
        "POST",
        "/v2/chat/completions",
        service_label="Sarvam Token Factory Chat API",
        json_body=body,
    )
