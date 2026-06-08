"""Assess signal batches and propose new or updated opportunities."""

import json
import re
from dataclasses import dataclass

from app.llm.client import LlmClient
from app.opportunity.schemas import ActiveOpportunitySummary, GraphContext, OpportunityCandidate, SignalRecord


@dataclass(frozen=True)
class PersistedSignal:
    id: str
    source: str
    title: str
    vertical: str | None


class OpportunityGeneratorService:
    """Use signal batch + graph context to produce opportunity candidates."""

    def __init__(self, llm: LlmClient) -> None:
        self._llm = llm

    def assess(
        self,
        *,
        signals: list[PersistedSignal],
        graph: GraphContext,
        active_opportunities: list[ActiveOpportunitySummary],
    ) -> OpportunityCandidate | None:
        if not signals:
            return None

        duplicate = self._find_duplicate(signals, active_opportunities)
        if duplicate:
            return OpportunityCandidate(
                title=duplicate.title,
                vertical=duplicate.vertical,
                summary="Updated confidence based on new supporting signals.",
                confidence=min(0.99, (duplicate.confidence or 0.5) + 0.05),
                recommended_action="Review refreshed evidence and decide whether to advance.",
                signal_ids=[signal.id for signal in signals],
                duplicate_of_opportunity_id=duplicate.id,
            )

        prompt = self._build_prompt(signals, graph, active_opportunities)
        completion = self._llm.complete(
            prompt,
            system=(
                "You assess batches of market signals for Elets Technomedia. "
                "Respond with JSON only: "
                '{"title":"","vertical":"","summary":"","confidence":0.0,"recommended_action":"","should_create":true}. '
                "Set should_create false when signals are too weak."
            ),
        )

        parsed = self._parse_response(completion.content, signals)
        if parsed:
            return parsed

        return self._stub_candidate(signals)

    @staticmethod
    def _find_duplicate(
        signals: list[PersistedSignal],
        active_opportunities: list[ActiveOpportunitySummary],
    ) -> ActiveOpportunitySummary | None:
        incoming_ids = {signal.id for signal in signals}
        for opportunity in active_opportunities:
            linked = set(opportunity.linked_signal_ids)
            if linked.intersection(incoming_ids):
                return opportunity

        primary_vertical = next((signal.vertical for signal in signals if signal.vertical), None)
        for opportunity in active_opportunities:
            if (
                primary_vertical
                and opportunity.vertical
                and opportunity.vertical.lower() == primary_vertical.lower()
            ):
                return opportunity
        return None

    @staticmethod
    def _build_prompt(
        signals: list[PersistedSignal],
        graph: GraphContext,
        active_opportunities: list[ActiveOpportunitySummary],
    ) -> str:
        signal_lines = []
        for signal in signals:
            signal_lines.append(
                f"- [{signal.source}] {signal.title} (vertical={signal.vertical or 'unknown'})"
            )

        active_lines = [
            f"- {item.title} ({item.vertical or 'general'}, confidence={item.confidence})"
            for item in active_opportunities[:5]
        ]

        return (
            "Assess whether this signal batch supports a new business opportunity.\n\n"
            f"Active verticals: {', '.join(graph.active_verticals) or 'none recorded'}\n"
            f"Recent events: {', '.join(graph.recent_events) or 'none recorded'}\n"
            f"Sponsor context: {graph.sponsor_activity_summary}\n\n"
            "Existing active opportunities:\n"
            f"{chr(10).join(active_lines) if active_lines else '- none'}\n\n"
            "New signals:\n"
            f"{chr(10).join(signal_lines)}\n"
        )

    def _parse_response(
        self,
        content: str,
        signals: list[PersistedSignal],
    ) -> OpportunityCandidate | None:
        match = re.search(r"\{.*\}", content, re.DOTALL)
        if not match:
            return None

        try:
            payload = json.loads(match.group(0))
        except json.JSONDecodeError:
            return None

        if not payload.get("should_create", True):
            return None

        title = str(payload.get("title") or "").strip()
        if not title:
            return None

        confidence_raw = payload.get("confidence", 0.5)
        try:
            confidence = float(confidence_raw)
        except (TypeError, ValueError):
            confidence = 0.5
        confidence = max(0.0, min(1.0, confidence))

        return OpportunityCandidate(
            title=title,
            vertical=str(payload.get("vertical") or signals[0].vertical or "").strip() or None,
            summary=str(payload.get("summary") or "").strip() or "New market opportunity identified.",
            confidence=confidence,
            recommended_action=str(payload.get("recommended_action") or "").strip()
            or "Evaluate event timing and sponsor outreach.",
            signal_ids=[signal.id for signal in signals],
        )

    @staticmethod
    def _stub_candidate(signals: list[PersistedSignal]) -> OpportunityCandidate:
        lead = signals[0]
        vertical = lead.vertical or "General"
        return OpportunityCandidate(
            title=f"{vertical} demand signal: {lead.title[:72]}",
            vertical=lead.vertical,
            summary=(
                f"Signal scanner identified {len(signals)} related items from "
                f"{', '.join(sorted({signal.source for signal in signals}))}."
            ),
            confidence=0.62,
            recommended_action="Validate sponsor appetite and draft an event brief.",
            signal_ids=[signal.id for signal in signals],
        )
