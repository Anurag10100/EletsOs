"""Load ecosystem graph context for opportunity assessment."""

from psycopg_pool import ConnectionPool

from app.opportunity.schemas import GraphContext


def load_graph_context(pool: ConnectionPool) -> GraphContext:
    """Read lightweight operational context from PostgreSQL."""
    with pool.connection() as conn:
        vertical_rows = conn.execute(
            """
            SELECT DISTINCT vertical
            FROM events
            WHERE status = 'active' AND vertical IS NOT NULL
            ORDER BY vertical
            LIMIT 10
            """
        ).fetchall()

        event_rows = conn.execute(
            """
            SELECT title
            FROM events
            WHERE status = 'active'
            ORDER BY created_at DESC
            LIMIT 5
            """
        ).fetchall()

        sponsor_row = conn.execute(
            """
            SELECT COUNT(*)::int AS total
            FROM events
            WHERE status = 'active' AND revenue_target IS NOT NULL
            """
        ).fetchone()

    active_verticals = [str(row["vertical"]) for row in vertical_rows if row.get("vertical")]
    recent_events = [str(row["title"]) for row in event_rows]
    sponsor_total = int(sponsor_row["total"]) if sponsor_row else 0

    return GraphContext(
        active_verticals=active_verticals,
        recent_events=recent_events,
        sponsor_activity_summary=(
            f"{sponsor_total} active events carry sponsor revenue targets."
            if sponsor_total
            else "No sponsor revenue targets recorded on active events."
        ),
    )
