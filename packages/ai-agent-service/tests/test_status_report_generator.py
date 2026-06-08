from unittest.mock import MagicMock, patch

from app.apm.status_report_generator import StatusReportGenerator


def test_status_report_generator_posts_result() -> None:
    settings = MagicMock()
    settings.api_server_internal_url = "http://localhost:4000"

    with patch("app.apm.status_report_generator.httpx.get") as mock_get, patch(
        "app.apm.status_report_generator.LlmClient"
    ) as mock_llm_cls, patch("app.apm.status_report_generator.ApiServerClient") as mock_api_cls:
        mock_get.return_value.json.return_value = {
            "context": {
                "event": {"title": "BFSI Forum", "vertical": "BFSI"},
                "summary": {
                    "completionPercent": 40,
                    "tasksCompleted": 2,
                    "tasksOverdue": 1,
                    "tasksTotal": 5,
                    "activeRiskFlags": 1,
                    "upcomingMilestones": ["Commercial Execution"],
                    "pipelineWeighted": 250000,
                    "pipelineDealCount": 2,
                },
                "riskFlags": [{"reason": "Task overdue"}],
                "milestones": [],
                "pipeline": {"openDealCount": 2, "weightedForecast": 250000},
            }
        }
        mock_get.return_value.raise_for_status = MagicMock()

        llm = MagicMock()
        llm.complete.return_value.content = "# Status Report\n\nAll good."
        mock_llm_cls.return_value = llm

        api = MagicMock()
        mock_api_cls.return_value = api

        generator = StatusReportGenerator(settings, llm=llm)
        result = generator.generate(
            "job-1",
            {"eventId": "event-1", "userId": "user-1"},
        )

    assert result["resultType"] == "StatusReportResult"
    api.post_agent_result.assert_called_once()
    generator.close()
