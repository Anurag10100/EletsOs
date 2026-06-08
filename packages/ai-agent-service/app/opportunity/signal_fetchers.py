"""Fetch and normalize market signals from configured external sources."""

from datetime import UTC, datetime, timedelta
from hashlib import sha1

from psycopg_pool import ConnectionPool

from app.opportunity.schemas import SignalRecord


def fetch_signals_for_source(slug: str, pool: ConnectionPool | None = None) -> list[SignalRecord]:
    """Return normalized signals for a source slug.

    Production connectors replace these development stubs in later work orders.
    LinkedIn ingestion remains deferred to the Integration Worker WO.
    """
    now = datetime.now(UTC).isoformat()
    batch_key = sha1(f"{slug}:{datetime.now(UTC).date().isoformat()}".encode()).hexdigest()[:8]

    if slug == "news_api":
        return [
            SignalRecord(
                source=slug,
                external_id=f"news-{batch_key}-bfsi",
                title="RBI signals stronger fintech partnership appetite",
                body="Policy commentary highlights demand for BFSI innovation forums in H2.",
                vertical="BFSI",
                observed_at=now,
            ),
            SignalRecord(
                source=slug,
                external_id=f"news-{batch_key}-health",
                title="National health AI adoption roadmap announced",
                body="Ministry guidance points to hospital-system modernization priorities.",
                vertical="Healthcare",
                observed_at=now,
            ),
        ]

    if slug == "gov_feed":
        return [
            SignalRecord(
                source=slug,
                external_id=f"gov-{batch_key}-edu",
                title="State education department invites industry collaboration",
                body="RFP language references ed-tech summits and public-private pilots.",
                vertical="Education",
                observed_at=now,
            )
        ]

    if slug == "linkedin":
        if pool is None:
            return []
        cutoff = datetime.now(UTC) - timedelta(days=7)
        with pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT external_id, title, body, vertical, observed_at
                FROM signals
                WHERE source = 'linkedin'
                  AND observed_at >= %s
                ORDER BY observed_at DESC
                LIMIT 100
                """,
                (cutoff,),
            ).fetchall()
        return [
            SignalRecord(
                source=slug,
                external_id=str(row["external_id"]),
                title=str(row["title"]),
                body=row.get("body"),
                vertical=row.get("vertical"),
                observed_at=row["observed_at"].isoformat()
                if hasattr(row["observed_at"], "isoformat")
                else str(row["observed_at"]),
            )
            for row in rows
            if row.get("external_id")
        ]

    return []
