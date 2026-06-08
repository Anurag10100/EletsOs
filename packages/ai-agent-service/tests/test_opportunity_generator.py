from app.config import Settings
from app.llm.client import LlmClient
from app.opportunity.graph_context import GraphContext
from app.opportunity.opportunity_generator import OpportunityGeneratorService, PersistedSignal
from app.opportunity.schemas import ActiveOpportunitySummary


def test_generator_returns_stub_candidate_when_llm_unconfigured() -> None:
    llm = LlmClient(Settings(llm_api_key=""))
    service = OpportunityGeneratorService(llm)

    candidate = service.assess(
        signals=[
            PersistedSignal(
                id="sig-1",
                source="news_api",
                title="RBI signals stronger fintech partnership appetite",
                vertical="BFSI",
            )
        ],
        graph=GraphContext(active_verticals=["BFSI"], recent_events=[], sponsor_activity_summary="none"),
        active_opportunities=[],
    )

    assert candidate is not None
    assert candidate.vertical == "BFSI"
    assert candidate.signal_ids == ["sig-1"]


def test_generator_updates_duplicate_vertical_opportunity() -> None:
    service = OpportunityGeneratorService(LlmClient(Settings(llm_api_key="")))
    candidate = service.assess(
        signals=[
            PersistedSignal(
                id="sig-2",
                source="gov_feed",
                title="State invites collaboration",
                vertical="BFSI",
            )
        ],
        graph=GraphContext(active_verticals=["BFSI"], recent_events=[], sponsor_activity_summary="none"),
        active_opportunities=[
            ActiveOpportunitySummary(
                id="opp-1",
                title="Existing BFSI summit",
                vertical="BFSI",
                confidence=0.7,
                linked_signal_ids=[],
            )
        ],
    )

    assert candidate is not None
    assert candidate.duplicate_of_opportunity_id == "opp-1"
    assert candidate.confidence > 0.7
