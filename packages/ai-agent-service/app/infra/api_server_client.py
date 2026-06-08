"""Post agent job results to the API Server internal callback."""

from typing import Any

import httpx

from app.config import Settings


class ApiServerClientError(Exception):
    """Raised when the API Server rejects an agent result callback."""


class ApiServerClient:
    """HTTP client for API Server internal endpoints."""

    def __init__(self, settings: Settings, http_client: httpx.Client | None = None) -> None:
        self._settings = settings
        self._http = http_client or httpx.Client(timeout=30.0)

    def close(self) -> None:
        self._http.close()

    def post_agent_result(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Deliver a completed job result to /internal/agent-results."""
        url = f"{self._settings.api_server_internal_url.rstrip('/')}/internal/agent-results"
        response = self._http.post(url, json=payload)
        if response.status_code >= 400:
            raise ApiServerClientError(
                f"Agent result callback failed ({response.status_code}): {response.text}"
            )
        if not response.content:
            return {}
        try:
            body = response.json()
        except ValueError:
            return {}
        return body if isinstance(body, dict) else {}

    def post_knowledge_query_result(self, payload: dict[str, Any]) -> None:
        """Deliver async knowledge query results to the API Server."""
        url = f"{self._settings.api_server_internal_url.rstrip('/')}/internal/knowledge-query-results"
        response = self._http.post(url, json=payload)
        if response.status_code >= 400:
            raise ApiServerClientError(
                f"Knowledge query callback failed ({response.status_code}): {response.text}"
            )
