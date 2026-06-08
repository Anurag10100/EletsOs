"""Periodic market signal scanning across enabled sources."""

from psycopg_pool import ConnectionPool

from app.opportunity.schemas import SignalRecord, SignalSourceStatus
from app.opportunity.signal_fetchers import fetch_signals_for_source


class SignalScanner:
    """Fetch and normalize signals from enabled PostgreSQL signal sources."""

    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool

    def list_enabled_sources(self) -> list[dict[str, str]]:
        with self._pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT slug, display_name
                FROM signal_sources
                WHERE enabled = true
                ORDER BY slug
                """
            ).fetchall()
        return [{"slug": str(row["slug"]), "display_name": str(row["display_name"])} for row in rows]

    def scan(self) -> tuple[list[SignalRecord], list[SignalSourceStatus]]:
        records: list[SignalRecord] = []
        statuses: list[SignalSourceStatus] = []

        for source in self.list_enabled_sources():
            slug = source["slug"]
            try:
                fetched = fetch_signals_for_source(slug, self._pool)
                records.extend(fetched)
                statuses.append(
                    SignalSourceStatus(
                        slug=slug,
                        healthy=True,
                        last_error=None,
                        signal_count=len(fetched),
                    )
                )
            except Exception as exc:  # noqa: BLE001 — report source health to API Server
                statuses.append(
                    SignalSourceStatus(
                        slug=slug,
                        healthy=False,
                        last_error=str(exc),
                        signal_count=0,
                    )
                )

        return records, statuses
