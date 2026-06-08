"""Generate strategic recommendations from portfolio patterns."""

import hashlib
import json

import httpx

from app.config import Settings
from app.infra.api_server_client import ApiServerClient
from app.llm.client import LlmClient


class StrategicRecommendationGenerator:
    """Analyzes portfolio patterns and proposes strategic recommendations."""

    def __init__(self, settings: Settings, llm: LlmClient | None = None) -> None:
        self._settings = settings
        self._llm = llm or LlmClient(settings)
        self._api = ApiServerClient(settings)

    def close(self) -> None:
        self._llm.close()
        self._api.close()

    def generate(self, job_id: str, _payload: dict | None = None) -> dict:
        context = self._fetch_context()
        verticals = context.get("verticalPerformance", [])
        active_patterns = set(context.get("activePatternKeys", []))
        signals = context.get("recentOpportunitySignals", [])

        if not verticals:
            result = {
                "resultType": "RecommendationResult",
                "jobId": job_id,
                "status": "skipped",
            }
            self._api.post_agent_result(result)
            return result

        top_vertical = max(verticals, key=lambda item: item.get("totalWeightedForecast") or 0)
        prompt = (
            "Analyze this portfolio data and propose ONE strategic recommendation.\n"
            f"Vertical performance: {json.dumps(verticals[:6])}\n"
            f"Recent opportunity signals: {json.dumps(signals[:6])}\n"
            f"Top vertical: {top_vertical.get('vertical')}\n"
            "Return JSON with keys: title, rationale, suggestedEventTitle, vertical, patternKey."
        )

        completion = self._llm.complete(
            prompt,
            system=(
                "You are a strategy analyst for a B2B events portfolio. "
                "Respond with valid JSON only. patternKey must be a short stable slug."
            ),
        )

        try:
            parsed = json.loads(completion.content.strip())
        except json.JSONDecodeError:
            parsed = {
                "title": f"Expand {top_vertical.get('vertical')} portfolio momentum",
                "rationale": completion.content.strip(),
                "suggestedEventTitle": f"{top_vertical.get('vertical')} Leadership Summit",
                "vertical": top_vertical.get("vertical") or "General",
                "patternKey": self._pattern_key(top_vertical.get("vertical") or "general"),
            }

        pattern_key = str(parsed.get("patternKey") or self._pattern_key(parsed.get("title", "")))
        if pattern_key in active_patterns:
            result = {
                "resultType": "RecommendationResult",
                "jobId": job_id,
                "status": "skipped",
                "patternKey": pattern_key,
            }
            self._api.post_agent_result(result)
            return result

        supporting_data = {
            "vertical": parsed.get("vertical") or top_vertical.get("vertical"),
            "suggestedEventTitle": parsed.get("suggestedEventTitle"),
            "verticalPerformance": verticals[:5],
            "recentOpportunitySignals": signals[:5],
            "topVertical": top_vertical,
        }

        result = {
            "resultType": "RecommendationResult",
            "jobId": job_id,
            "status": "ready",
            "title": str(parsed.get("title") or "Strategic portfolio recommendation"),
            "rationale": str(parsed.get("rationale") or ""),
            "patternKey": pattern_key,
            "supportingData": supporting_data,
        }
        self._api.post_agent_result(result)
        return result

    def _fetch_context(self) -> dict:
        url = (
            f"{self._settings.api_server_internal_url.rstrip('/')}"
            "/internal/portfolio/recommendation-context"
        )
        response = httpx.get(url, timeout=30.0)
        response.raise_for_status()
        body = response.json()
        context = body.get("context")
        return context if isinstance(context, dict) else {}

    def _pattern_key(self, seed: str) -> str:
        digest = hashlib.sha1(seed.encode("utf-8")).hexdigest()[:12]
        return f"pattern-{digest}"
