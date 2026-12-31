from typing import Any, Dict, Optional

from app.services.sarvam_client import (
    require_voice_agents_config,
    safe_identifier,
    sarvam_request,
)


async def list_deployments() -> Any:
    base_url, api_key, org_id, workspace_id = require_voice_agents_config()
    return await sarvam_request(
        "GET",
        f"/api/app-authoring/v1/orgs/{org_id}/workspaces/{workspace_id}/deployments",
        service_label="Sarvam Voice Agents Deployments API",
        base_url=base_url,
        auth_header={"X-API-Key": api_key},
    )


async def create_deployment(payload: Dict[str, Any]) -> Any:
    base_url, api_key, org_id, workspace_id = require_voice_agents_config()
    return await sarvam_request(
        "POST",
        f"/api/app-authoring/v1/orgs/{org_id}/workspaces/{workspace_id}/deployments",
        service_label="Sarvam Voice Agents Deployments API",
        base_url=base_url,
        auth_header={"X-API-Key": api_key},
        json_body=payload,
    )


async def get_deployment(deployment_id: str) -> Any:
    base_url, api_key, org_id, workspace_id = require_voice_agents_config()
    clean_id = safe_identifier(deployment_id, "deployment_id")
    return await sarvam_request(
        "GET",
        f"/api/app-authoring/v1/orgs/{org_id}/workspaces/{workspace_id}/deployments/{clean_id}",
        service_label="Sarvam Voice Agents Deployments API",
        base_url=base_url,
        auth_header={"X-API-Key": api_key},
    )


async def list_boards() -> Any:
    base_url, api_key, org_id, workspace_id = require_voice_agents_config()
    return await sarvam_request(
        "GET",
        f"/api/analytics/v1/{org_id}/{workspace_id}/boards",
        service_label="Sarvam Voice Agents Analytics API",
        base_url=base_url,
        auth_header={"X-API-Key": api_key},
    )


async def list_interactions(
    app_id: str,
    *,
    start_datetime: Optional[str] = None,
    end_datetime: Optional[str] = None,
    filter_conditions: Optional[str] = None,
) -> Any:
    base_url, api_key, org_id, workspace_id = require_voice_agents_config()
    clean_app_id = safe_identifier(app_id, "app_id")
    params: dict[str, str] = {}
    if start_datetime:
        params["start_datetime"] = start_datetime
    if end_datetime:
        params["end_datetime"] = end_datetime
    if filter_conditions:
        params["filter_conditions"] = filter_conditions

    return await sarvam_request(
        "GET",
        f"/api/analytics/v1/{org_id}/{workspace_id}/{clean_app_id}/interactions",
        service_label="Sarvam Voice Agents Analytics API",
        base_url=base_url,
        auth_header={"X-API-Key": api_key},
        params=params or None,
    )
