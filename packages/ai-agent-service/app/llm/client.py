"""OpenAI-compatible LLM client for synchronous intelligence queries."""

from dataclasses import dataclass

import httpx

from app.config import Settings


class LlmClientError(Exception):
    """Raised when the LLM provider returns an error response."""


@dataclass(frozen=True)
class LlmCompletion:
    """Normalized chat completion result."""

    content: str
    model: str
    provider: str = "openai-compatible"


class LlmClient:
    """Thin wrapper around an OpenAI-compatible chat completions API."""

    def __init__(self, settings: Settings, http_client: httpx.Client | None = None) -> None:
        self._settings = settings
        self._http = http_client or httpx.Client(timeout=60.0)

    def close(self) -> None:
        self._http.close()

    @property
    def is_configured(self) -> bool:
        return bool(self._settings.llm_api_key.strip())

    def complete(
        self,
        prompt: str,
        *,
        system: str | None = None,
        model: str | None = None,
    ) -> LlmCompletion:
        """Run a chat completion. Uses a stub when no API key is configured."""
        resolved_model = model or self._settings.llm_model

        if not self.is_configured:
            return LlmCompletion(
                content=(
                    f"[stub] Received prompt ({len(prompt)} chars). "
                    "Configure LLM_API_KEY for live responses."
                ),
                model=resolved_model,
                provider="stub",
            )

        messages: list[dict[str, str]] = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": prompt})

        response = self._http.post(
            f"{self._settings.llm_api_base.rstrip('/')}/chat/completions",
            headers={
                "Authorization": f"Bearer {self._settings.llm_api_key}",
                "Content-Type": "application/json",
            },
            json={"model": resolved_model, "messages": messages},
        )

        if response.status_code >= 400:
            raise LlmClientError(f"LLM request failed ({response.status_code}): {response.text}")

        payload = response.json()
        try:
            content = payload["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as exc:
            raise LlmClientError("Unexpected LLM response shape") from exc

        return LlmCompletion(content=content, model=payload.get("model", resolved_model))
