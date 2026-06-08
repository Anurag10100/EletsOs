"""Regenerate a single event draft section."""

from datetime import UTC, datetime

from app.config import Settings
from app.events.context_loader import load_event_draft_context
from app.events.draft_generator import EventDraftGenerator
from psycopg_pool import ConnectionPool

from app.infra.api_server_client import ApiServerClient
from app.llm.client import LlmClient


class DraftSectionRegenerator:
    """Regenerates one named section without touching others."""

    def __init__(self, settings: Settings, pool: ConnectionPool, llm: LlmClient | None = None) -> None:
        self._settings = settings
        self._pool = pool
        self._llm = llm or LlmClient(settings)
        self._api = ApiServerClient(settings)
        self._generator = EventDraftGenerator(settings, pool, self._llm)

    def close(self) -> None:
        self._llm.close()
        self._api.close()

    def regenerate(self, job_id: str, payload: dict) -> dict:
        event_draft_id = str(payload.get("eventDraftId") or payload.get("event_draft_id") or "")
        user_id = str(payload.get("userId") or payload.get("user_id") or "")
        section = str(payload.get("section") or "")
        title = str(payload.get("title") or "Untitled event")
        vertical = str(payload.get("vertical") or "General")
        context = payload.get("context") if isinstance(payload.get("context"), dict) else {}

        if not event_draft_id or not user_id or not section:
            raise ValueError("eventDraftId, userId, and section are required")

        graph_context = load_event_draft_context(self._pool, vertical=vertical, opportunity_context=context)
        section_data = self._generator._generate_section(
            section=section,
            title=title,
            vertical=vertical,
            graph_context=graph_context,
            generated_at=datetime.now(UTC).isoformat(),
        )

        result = {
            "resultType": "DraftSectionRegenerated",
            "jobId": job_id,
            "eventDraftId": event_draft_id,
            "userId": user_id,
            "section": section,
            "sectionData": section_data,
            "status": "ready",
        }
        self._api.post_agent_result(result)
        return result
