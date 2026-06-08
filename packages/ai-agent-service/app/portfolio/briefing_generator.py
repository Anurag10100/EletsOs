"""Generate executive briefings from portfolio context."""

import json

import httpx

from app.config import Settings
from app.infra.api_server_client import ApiServerClient
from app.llm.client import LlmClient


class BriefingGenerator:
    """Fetches portfolio context and produces an executive briefing."""

    def __init__(self, settings: Settings, llm: LlmClient | None = None) -> None:
        self._settings = settings
        self._llm = llm or LlmClient(settings)
        self._api = ApiServerClient(settings)

    def close(self) -> None:
        self._llm.close()
        self._api.close()

    def generate(self, job_id: str, payload: dict) -> dict:
        briefing_type = payload.get("briefingType") or payload.get("briefing_type") or "scheduled"
        requested_by = payload.get("userId") or payload.get("user_id")

        context = self._fetch_context()
        portfolio = context.get("portfolio", {})
        events = portfolio.get("events", [])
        risk_flags = context.get("riskFlags", [])
        opportunities = context.get("newOpportunities", [])
        pipeline_moves = context.get("pipelineMovements", [])

        prompt = (
            "Write an executive briefing for EletsOS leadership covering:\n"
            f"- Active events ({len(events)}): summarize completion and pipeline health\n"
            f"- Events at risk: {[event.get('title') for event in events if event.get('activeRiskFlags', 0) > 0 or event.get('atRiskRevenue')]}\n"
            f"- Risk flags: {[flag.get('reason') for flag in risk_flags[:8]]}\n"
            f"- New opportunities: {[opp.get('title') for opp in opportunities[:5]]}\n"
            f"- Pipeline movements: {[move.get('title') for move in pipeline_moves[:5]]}\n"
            "Include sections: Key Developments, Events at Risk, Pipeline Movements, "
            "New Opportunities, Decisions Requiring Leadership Input."
        )

        completion = self._llm.complete(
            prompt,
            system=(
                "You are the Chief of Staff for a B2B events business. "
                "Write concise markdown briefings with clear headings and bullet points. "
                "End with 2-4 concrete action items."
            ),
        )

        action_items = self._build_action_items(events, risk_flags, opportunities)
        normalized_type = "on_demand" if briefing_type == "on_demand" else "scheduled"

        result = {
            "resultType": "BriefingResult",
            "jobId": job_id,
            "status": "ready",
            "briefingType": normalized_type,
            "content": completion.content.strip(),
            "actionItems": action_items,
            "requestedBy": requested_by,
        }
        self._api.post_agent_result(result)
        return result

    def _fetch_context(self) -> dict:
        url = (
            f"{self._settings.api_server_internal_url.rstrip('/')}"
            "/internal/portfolio/briefing-context"
        )
        response = httpx.get(url, timeout=30.0)
        response.raise_for_status()
        body = response.json()
        context = body.get("context")
        return context if isinstance(context, dict) else {}

    def _build_action_items(self, events: list, risk_flags: list, opportunities: list) -> list[dict]:
        items: list[dict] = []
        for event in events[:3]:
            if event.get("activeRiskFlags", 0) > 0:
                items.append(
                    {
                        "label": f"Review risks for {event.get('title')}",
                        "link": f"/events/{event.get('eventId')}/workspace",
                        "entityType": "event",
                        "entityId": str(event.get("eventId")),
                    }
                )
        for opportunity in opportunities[:2]:
            items.append(
                {
                    "label": f"Review opportunity: {opportunity.get('title')}",
                    "link": f"/opportunities/{opportunity.get('id')}",
                    "entityType": "opportunity",
                    "entityId": str(opportunity.get("id")),
                }
            )
        if not items and risk_flags:
            flag = risk_flags[0]
            items.append(
                {
                    "label": f"Address risk: {flag.get('reason', 'Open risk flag')}",
                    "link": f"/events/{flag.get('eventId')}/workspace",
                    "entityType": "event",
                    "entityId": str(flag.get("eventId")),
                }
            )
        return items
