import httpx

from app.config import Settings
from app.llm.client import LlmClient


def test_complete_returns_stub_when_api_key_missing() -> None:
    client = LlmClient(Settings(llm_api_key=""))
    result = client.complete("Hello")
    assert result.provider == "stub"
    assert "Hello" in result.content or "stub" in result.content.lower()
    client.close()


def test_complete_calls_openai_compatible_api() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path.endswith("/chat/completions")
        return httpx.Response(
            200,
            json={
                "model": "gpt-4o-mini",
                "choices": [{"message": {"content": "Done."}}],
            },
        )

    transport = httpx.MockTransport(handler)
    http_client = httpx.Client(transport=transport)
    client = LlmClient(
        Settings(llm_api_key="secret", llm_api_base="https://example.com/v1"),
        http_client=http_client,
    )

    result = client.complete("Run analysis")
    assert result.content == "Done."
    assert result.provider == "openai-compatible"
    client.close()
