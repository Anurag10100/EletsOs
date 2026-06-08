from unittest.mock import MagicMock, patch

from app.config import Settings
from app.events.draft_generator import EventDraftGenerator


def test_generate_posts_all_sections() -> None:
    settings = Settings(llm_api_key="")
    pool = MagicMock()
    generator = EventDraftGenerator(settings, pool)

    with patch.object(generator, "_api") as mock_api, patch(
        "app.events.draft_generator.load_event_draft_context"
    ) as mock_context:
        mock_context.return_value = MagicMock(
            past_events=["BFSI Summit 2025"],
            memory_snippets=["Past proposal notes"],
            opportunity_summary="Strong sponsor demand",
        )
        result = generator.generate(
            "job-1",
            {
                "eventDraftId": "draft-1",
                "userId": "user-1",
                "title": "BFSI Innovation Forum",
                "vertical": "BFSI",
                "context": {"summary": "Strong sponsor demand"},
            },
        )

    assert result["status"] == "ready"
    assert len(result["sections"]) == 5
    mock_api.post_agent_result.assert_called_once()
