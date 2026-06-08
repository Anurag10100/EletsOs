from unittest.mock import MagicMock, patch

from app.portfolio.briefing_generator import BriefingGenerator


def test_briefing_generator_posts_result() -> None:
    settings = MagicMock()
    settings.api_server_internal_url = "http://localhost:4000"

    with patch("app.portfolio.briefing_generator.httpx.get") as mock_get, patch(
        "app.portfolio.briefing_generator.LlmClient"
    ) as mock_llm_cls, patch("app.portfolio.briefing_generator.ApiServerClient") as mock_api_cls:
        mock_get.return_value.json.return_value = {
            "context": {
                "portfolio": {"events": [{"eventId": "event-1", "title": "BFSI Forum", "activeRiskFlags": 1}]},
                "riskFlags": [{"eventId": "event-1", "reason": "Task overdue"}],
                "newOpportunities": [{"id": "opp-1", "title": "GCC Summit"}],
                "pipelineMovements": [],
            }
        }
        mock_get.return_value.raise_for_status = MagicMock()

        llm = MagicMock()
        llm.complete.return_value.content = "# Executive Briefing\n\nAll good."
        mock_llm_cls.return_value = llm

        api = MagicMock()
        mock_api_cls.return_value = api

        generator = BriefingGenerator(settings, llm=llm)
        result = generator.generate("job-1", {"briefingType": "scheduled"})

    assert result["resultType"] == "BriefingResult"
    api.post_agent_result.assert_called_once()
    generator.close()
