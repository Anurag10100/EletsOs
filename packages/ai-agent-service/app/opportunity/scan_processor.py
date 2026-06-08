"""Orchestrate signal scanning, persistence callbacks, and opportunity generation."""

from psycopg_pool import ConnectionPool

from app.config import Settings
from app.infra.api_server_client import ApiServerClient
from app.llm.client import LlmClient
from app.opportunity.graph_context import load_graph_context
from app.opportunity.opportunity_generator import OpportunityGeneratorService, PersistedSignal
from app.opportunity.schemas import ActiveOpportunitySummary
from app.opportunity.signal_scanner import SignalScanner


class ScanProcessor:
    """Runs one full scan cycle and posts results to the API Server."""

    def __init__(self, settings: Settings, pool: ConnectionPool, llm: LlmClient | None = None) -> None:
        self._settings = settings
        self._pool = pool
        self._llm = llm or LlmClient(settings)
        self._api = ApiServerClient(settings)
        self._scanner = SignalScanner(pool)
        self._generator = OpportunityGeneratorService(self._llm)

    def close(self) -> None:
        self._llm.close()
        self._api.close()

    def run(self, job_id: str) -> dict:
        records, source_statuses = self._scanner.scan()

        batch_payload = {
            "resultType": "SignalBatchResult",
            "jobId": job_id,
            "signals": [
                {
                    "source": record.source,
                    "externalId": record.external_id,
                    "title": record.title,
                    "body": record.body,
                    "vertical": record.vertical,
                    "observedAt": record.observed_at,
                }
                for record in records
            ],
            "sources": [
                {
                    "slug": status.slug,
                    "healthy": status.healthy,
                    "lastError": status.last_error,
                    "signalCount": status.signal_count,
                }
                for status in source_statuses
            ],
        }
        batch_response = self._api.post_agent_result(batch_payload)
        persisted = self._map_persisted_signals(batch_response, records)

        graph = load_graph_context(self._pool)
        active = self._load_active_opportunities()
        candidate = self._generator.assess(signals=persisted, graph=graph, active_opportunities=active)

        opportunity_response: dict | None = None
        if candidate:
            opportunity_payload = {
                "resultType": "OpportunityCreatedResult",
                "jobId": job_id,
                "action": "update" if candidate.duplicate_of_opportunity_id else "create",
                "opportunityId": candidate.duplicate_of_opportunity_id,
                "opportunity": {
                    "title": candidate.title,
                    "vertical": candidate.vertical,
                    "summary": candidate.summary,
                    "confidence": candidate.confidence,
                    "recommendedAction": candidate.recommended_action,
                    "signalIds": candidate.signal_ids,
                },
            }
            opportunity_response = self._api.post_agent_result(opportunity_payload)

        return {
            "task_type": "ScanMarketSignals",
            "status": "completed",
            "job_id": job_id,
            "signal_count": len(persisted),
            "opportunity": opportunity_response,
        }

    def _map_persisted_signals(self, response: dict, records: list) -> list[PersistedSignal]:
        persisted_raw = response.get("signals")
        if isinstance(persisted_raw, list) and persisted_raw:
            return [
                PersistedSignal(
                    id=str(item["id"]),
                    source=str(item.get("source") or ""),
                    title=str(item.get("title") or ""),
                    vertical=item.get("vertical"),
                )
                for item in persisted_raw
                if isinstance(item, dict) and item.get("id")
            ]

        lookup = {record.external_id: record for record in records}
        return [
            PersistedSignal(
                id=record.external_id,
                source=record.source,
                title=record.title,
                vertical=record.vertical,
            )
            for record in records
        ]

    def _load_active_opportunities(self) -> list[ActiveOpportunitySummary]:
        with self._pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT o.id, o.title, o.vertical, o.confidence,
                       COALESCE(array_agg(os.signal_id::text) FILTER (WHERE os.signal_id IS NOT NULL), '{}') AS signal_ids
                FROM opportunities o
                LEFT JOIN opportunity_signals os ON os.opportunity_id = o.id
                WHERE o.status = 'active'
                GROUP BY o.id
                ORDER BY o.created_at DESC
                LIMIT 25
                """
            ).fetchall()

        result: list[ActiveOpportunitySummary] = []
        for row in rows:
            linked = row.get("signal_ids") or []
            result.append(
                ActiveOpportunitySummary(
                    id=str(row["id"]),
                    title=str(row["title"]),
                    vertical=row.get("vertical"),
                    confidence=float(row["confidence"]) if row.get("confidence") is not None else None,
                    linked_signal_ids=[str(value) for value in linked if value],
                )
            )
        return result
