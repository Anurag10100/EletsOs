"""Nightly sponsor scoring for organization records."""

import httpx

from app.config import Settings
from app.infra.api_server_client import ApiServerClient
from app.llm.client import LlmClient


class SponsorScoringProcessor:
    """Scores sponsor organizations and posts SponsorScoreResult callbacks."""

    def __init__(self, settings: Settings, llm: LlmClient | None = None) -> None:
        self._settings = settings
        self._llm = llm or LlmClient(settings)
        self._api = ApiServerClient(settings)

    def close(self) -> None:
        self._llm.close()
        self._api.close()

    def run(self, job_id: str) -> dict:
        targets = self._fetch_targets()
        scored = 0

        for target in targets:
            score = self._score_target(target)
            payload = {
                "resultType": "SponsorScoreResult",
                "jobId": job_id,
                "organizationId": target["organizationId"],
                **score,
            }
            self._api.post_agent_result(payload)
            scored += 1

        return {"status": "completed", "organizationsScored": scored}

    def _fetch_targets(self) -> list[dict]:
        url = f"{self._settings.api_server_internal_url.rstrip('/')}/internal/revenue/sponsor-scoring-targets"
        response = httpx.get(url, timeout=30.0)
        response.raise_for_status()
        body = response.json()
        organizations = body.get("organizations")
        return organizations if isinstance(organizations, list) else []

    def _score_target(self, target: dict) -> dict:
        deal_count = int(target.get("dealCount") or 0)
        event_count = int(target.get("eventParticipationCount") or 0)
        memory_count = int(target.get("memoryItemCount") or 0)
        signal_strength = deal_count + event_count + memory_count

        if signal_strength == 0:
            return {
                "likelihood": 0.2,
                "budgetMin": None,
                "budgetMax": None,
                "timing": "Insufficient data — revisit after more engagement signals",
                "signals": ["No deals, events, or memory items linked yet"],
                "confidence": "low",
            }

        prompt = (
            f"Score sponsor likelihood for organization '{target.get('name')}' "
            f"in sector '{target.get('sector') or 'unknown'}'. "
            f"Deals: {deal_count} (won {target.get('wonDealCount', 0)}), "
            f"open pipeline value: {target.get('openPipelineValue', 0)}, "
            f"event participation: {event_count}, memory items: {memory_count}, "
            f"recent stages: {', '.join(target.get('recentDealStages') or []) or 'none'}, "
            f"engagement roles: {', '.join(target.get('engagementRoles') or []) or 'none'}. "
            "Respond in concise prose suitable for a sales team."
        )
        completion = self._llm.complete(
            prompt,
            system=(
                "You assess B2B event sponsorship likelihood. "
                "Infer a 0-1 likelihood, INR budget range, outreach timing, and 3 bullet signals."
            ),
        )

        confidence = "low" if signal_strength < 2 else "high"
        likelihood = min(0.95, 0.35 + signal_strength * 0.1 + int(target.get("wonDealCount") or 0) * 0.1)
        open_value = float(target.get("openPipelineValue") or 0)
        budget_min = open_value * 0.5 if open_value else None
        budget_max = open_value * 1.2 if open_value else None

        signals = [
            f"{deal_count} historical deal(s)",
            f"{event_count} recorded event participation(s)",
            f"{memory_count} linked memory item(s)",
        ]

        return {
            "likelihood": round(likelihood, 2),
            "budgetMin": budget_min,
            "budgetMax": budget_max,
            "timing": completion.content.strip().split("\n")[0][:240],
            "signals": signals,
            "confidence": confidence,
        }
