"""Load ecosystem and memory context for event draft generation."""

from dataclasses import dataclass

from psycopg_pool import ConnectionPool  # noqa: TC002 — runtime pool dependency


@dataclass(frozen=True)
class EventDraftContext:
    past_events: list[str]
    memory_snippets: list[str]
    opportunity_summary: str | None


def load_event_draft_context(
    pool: ConnectionPool,
    *,
    vertical: str,
    opportunity_context: dict | None = None,
) -> EventDraftContext:
    with pool.connection() as conn:
        event_rows = conn.execute(
            """
            SELECT title
            FROM events
            WHERE status = 'active' AND (vertical = %s OR vertical IS NULL)
            ORDER BY created_at DESC
            LIMIT 5
            """,
            (vertical,),
        ).fetchall()

        memory_rows = conn.execute(
            """
            SELECT COALESCE(NULLIF(summary, ''), NULLIF(content, ''), title) AS snippet
            FROM memory_items
            WHERE processing_status = 'ready'
            ORDER BY created_at DESC
            LIMIT 5
            """
        ).fetchall()

    summary = None
    if opportunity_context and isinstance(opportunity_context.get("summary"), str):
        summary = opportunity_context["summary"]

    return EventDraftContext(
        past_events=[str(row["title"]) for row in event_rows],
        memory_snippets=[str(row["snippet"]) for row in memory_rows if row.get("snippet")],
        opportunity_summary=summary,
    )
