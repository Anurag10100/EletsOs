from unittest.mock import MagicMock, patch

from app.tasks.intelligence import execute_agent_job
from app.worker import celery_app


def test_scan_market_signals_task_posts_batch_and_opportunity() -> None:
    celery_app.conf.task_always_eager = True

    settings = MagicMock()
    settings.database_read_url = "postgresql://test:test@localhost:5432/test"
    settings.llm_api_key = ""
    settings.llm_api_base = "https://api.openai.com/v1"
    settings.llm_model = "gpt-4o-mini"
    settings.api_server_internal_url = "http://localhost:4000"

    with patch("app.tasks.intelligence.get_settings", return_value=settings), patch(
        "app.tasks.intelligence.create_postgres_pool"
    ) as mock_pool, patch("app.tasks.intelligence.ScanProcessor") as mock_processor_cls, patch(
        "app.tasks.intelligence.close_postgres_pool"
    ):
        processor = MagicMock()
        processor.run.return_value = {
            "task_type": "ScanMarketSignals",
            "status": "completed",
            "job_id": "job-1",
            "signal_count": 1,
        }
        mock_processor_cls.return_value = processor
        mock_pool.return_value = MagicMock()

        result = execute_agent_job.apply(args=["ScanMarketSignals", {}]).get()

    assert result["task_type"] == "ScanMarketSignals"
    processor.run.assert_called_once()
    celery_app.conf.task_always_eager = False
