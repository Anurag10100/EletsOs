from unittest.mock import MagicMock, patch

from app.memory.summary_service import SummaryService
from app.tasks.intelligence import execute_agent_job
from app.worker import celery_app


def test_execute_agent_job_process_memory_item() -> None:
    celery_app.conf.task_always_eager = True

    settings = MagicMock()
    settings.llm_api_key = ""
    settings.llm_api_base = "https://api.openai.com/v1"
    settings.llm_model = "gpt-4o-mini"
    settings.embedding_model = "text-embedding-3-small"
    settings.speech_api_base = "https://api.openai.com/v1"
    settings.speech_model = "whisper-1"
    settings.api_server_internal_url = "http://localhost:4000"

    with patch("app.tasks.intelligence.get_settings", return_value=settings), patch(
        "app.memory.processor.ApiServerClient.post_agent_result"
    ) as mock_post, patch.object(
        SummaryService, "summarize", return_value="Concise summary"
    ):
        result = execute_agent_job.apply(
            args=[
                "ProcessMemoryItem",
                {
                    "memoryItemId": "mem-1",
                    "userId": "user-1",
                    "title": "Meeting notes",
                    "content": "We discussed the summit agenda.",
                },
            ]
        ).get()

    assert result["status"] == "completed"
    assert result["task_type"] == "ProcessMemoryItem"
    mock_post.assert_called_once()
    assert mock_post.call_args.args[0]["summary"] == "Concise summary"
    celery_app.conf.task_always_eager = False


def test_execute_agent_job_knowledge_query() -> None:
    celery_app.conf.task_always_eager = True

    settings = MagicMock()
    settings.database_read_url = "postgresql://test:test@localhost:5432/test"
    settings.llm_api_key = ""
    settings.llm_api_base = "https://api.openai.com/v1"
    settings.llm_model = "gpt-4o-mini"
    settings.api_server_internal_url = "http://localhost:4000"

    with patch("app.tasks.intelligence.get_settings", return_value=settings), patch(
        "app.tasks.intelligence.create_postgres_pool"
    ) as mock_pool, patch("app.tasks.intelligence.LlmClient") as mock_llm_cls, patch(
        "app.tasks.intelligence.KnowledgeQueryProcessor"
    ) as mock_processor_cls, patch(
        "app.tasks.intelligence.close_postgres_pool"
    ):
        processor = MagicMock()
        processor.run.return_value = {
            "resultType": "KnowledgeQueryResult",
            "jobId": "job-1",
            "answer": "Answer text",
            "citations": [],
        }
        mock_processor_cls.return_value = processor
        mock_llm_cls.return_value = MagicMock()
        mock_pool.return_value = MagicMock()

        result = execute_agent_job.apply(
            args=[
                "KnowledgeQuery",
                {
                    "query": "What happened?",
                    "userId": "user-1",
                    "sessionId": "session-1",
                },
            ]
        ).get()

    assert result["status"] == "completed"
    assert result["task_type"] == "KnowledgeQuery"
    processor.run.assert_called_once()
    celery_app.conf.task_always_eager = False
