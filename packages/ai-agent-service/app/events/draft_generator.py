"""Generate all sections of an event draft."""

from datetime import UTC, datetime

from app.config import Settings
from app.events.context_loader import EventDraftContext, load_event_draft_context
from app.infra.api_server_client import ApiServerClient
from psycopg_pool import ConnectionPool
from app.llm.client import LlmClient


SECTION_ORDER = [
    "market_analysis",
    "programme_plan",
    "stakeholder_map",
    "commercial_plan",
    "overview",
]


class EventDraftGenerator:
    """Produces five structured draft sections and posts them to the API Server."""

    def __init__(self, settings: Settings, pool: ConnectionPool, llm: LlmClient | None = None) -> None:
        self._settings = settings
        self._pool = pool
        self._llm = llm or LlmClient(settings)
        self._api = ApiServerClient(settings)

    def close(self) -> None:
        self._llm.close()
        self._api.close()

    def generate(self, job_id: str, payload: dict) -> dict:
        event_draft_id = str(payload.get("eventDraftId") or payload.get("event_draft_id") or "")
        user_id = str(payload.get("userId") or payload.get("user_id") or "")
        title = str(payload.get("title") or "Untitled event")
        vertical = str(payload.get("vertical") or "General")
        context = payload.get("context") if isinstance(payload.get("context"), dict) else {}

        if not event_draft_id or not user_id:
            raise ValueError("eventDraftId and userId are required")

        graph_context = load_event_draft_context(self._pool, vertical=vertical, opportunity_context=context)
        sections = {}
        generated_at = datetime.now(UTC).isoformat()

        for section in SECTION_ORDER:
            sections[section] = self._generate_section(
                section=section,
                title=title,
                vertical=vertical,
                graph_context=graph_context,
                generated_at=generated_at,
            )

        result = {
            "resultType": "EventDraftSectionsReady",
            "jobId": job_id,
            "eventDraftId": event_draft_id,
            "userId": user_id,
            "status": "ready",
            "sections": sections,
        }
        self._api.post_agent_result(result)
        return result

    def _generate_section(
        self,
        *,
        section: str,
        title: str,
        vertical: str,
        graph_context: EventDraftContext,
        generated_at: str,
    ) -> dict:
        prompt = (
            f"Draft the {section.replace('_', ' ')} section for an event titled '{title}' "
            f"in the {vertical} vertical. "
            f"Past events: {', '.join(graph_context.past_events) or 'none'}. "
            f"Memory snippets: {' | '.join(graph_context.memory_snippets[:3]) or 'none'}. "
            f"Opportunity context: {graph_context.opportunity_summary or 'none'}."
        )
        completion = self._llm.complete(
            prompt,
            system="Write concise planning prose suitable for an event operations team.",
        )
        sources = ["inference"]
        if graph_context.past_events:
            sources.append("graph")
        if graph_context.memory_snippets:
            sources.append("memory")
        if graph_context.opportunity_summary:
            sources.append("signal")

        return {
            "content": completion.content.strip(),
            "sources": sources,
            "generatedAt": generated_at,
        }
