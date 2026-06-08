from unittest.mock import MagicMock, patch

from app.tasks.sponsor_scoring import score_sponsors
from app.worker import celery_app


def test_score_sponsors_task_posts_results() -> None:
    celery_app.conf.task_always_eager = True

    settings = MagicMock()
    settings.api_server_internal_url = "http://localhost:4000"

    with patch("app.tasks.sponsor_scoring.get_settings", return_value=settings), patch(
        "app.tasks.sponsor_scoring.SponsorScoringProcessor"
    ) as mock_processor_cls:
        processor = MagicMock()
        processor.run.return_value = {"status": "completed", "organizationsScored": 2}
        mock_processor_cls.return_value = processor

        result = score_sponsors.apply().get()

    assert result["organizationsScored"] == 2
    processor.run.assert_called_once()
    processor.close.assert_called_once()
    celery_app.conf.task_always_eager = False
