"""Generate on-demand event status reports."""

import httpx

from app.config import Settings
from app.infra.api_server_client import ApiServerClient
from app.llm.client import LlmClient


class StatusReportGenerator:
    """Fetches workspace context and produces a structured status report."""

    def __init__(self, settings: Settings, llm: LlmClient | None = None) -> None:
        self._settings = settings
        self._llm = llm or LlmClient(settings)
        self._api = ApiServerClient(settings)

    def close(self) -> None:
        self._llm.close()
        self._api.close()

    def generate(self, job_id: str, payload: dict) -> dict:
        event_id = str(payload.get("eventId") or payload.get("event_id") or "")
        user_id = str(payload.get("userId") or payload.get("user_id") or "")
        if not event_id or not user_id:
            raise ValueError("eventId and userId are required")

        context = self._fetch_context(event_id)
        event = context.get("event", {})
        summary = context.get("summary", {})
        risk_flags = context.get("riskFlags", [])
        milestones = context.get("milestones", [])
        pipeline = context.get("pipeline", {})

        prompt = (
            f"Write an executive status report for the event '{event.get('title')}' "
            f"({event.get('vertical') or 'general vertical'}). "
            f"Task completion: {summary.get('completionPercent', 0)}% "
            f"({summary.get('tasksCompleted', 0)}/{summary.get('tasksTotal', 0)} done, "
            f"{summary.get('tasksOverdue', 0)} overdue). "
            f"Active risk flags: {summary.get('activeRiskFlags', 0)}. "
            f"Upcoming milestones: {', '.join(summary.get('upcomingMilestones') or []) or 'none'}. "
            f"Pipeline: {pipeline.get('openDealCount', 0)} open deals, "
            f"weighted forecast {pipeline.get('weightedForecast')}. "
            f"Risk details: {[flag.get('reason') for flag in risk_flags[:5]]}. "
            "Use clear sections: Executive Summary, Progress, Risks, Milestones, Revenue Pipeline, Next Steps."
        )

        completion = self._llm.complete(
            prompt,
            system=(
                "You write concise, professional event execution status reports for conference producers. "
                "Use markdown headings and bullet points. Be factual and action-oriented."
            ),
        )

        result = {
            "resultType": "StatusReportResult",
            "jobId": job_id,
            "eventId": event_id,
            "userId": user_id,
            "status": "ready",
            "content": completion.content.strip(),
            "summary": summary,
        }
        self._api.post_agent_result(result)
        return result

    def _fetch_context(self, event_id: str) -> dict:
        url = (
            f"{self._settings.api_server_internal_url.rstrip('/')}"
            f"/internal/apm/events/{event_id}/status-report-context"
        )
        response = httpx.get(url, timeout=30.0)
        response.raise_for_status()
        body = response.json()
        context = body.get("context")
        return context if isinstance(context, dict) else {}
