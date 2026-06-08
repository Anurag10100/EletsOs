from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.config import Settings
from app.llm.client import LlmClient, LlmCompletion
from app.main import create_app


def test_agent_query_returns_stub_without_api_key() -> None:
    app = create_app(
        settings=Settings(environment="test", llm_api_key=""),
        check_postgres_fn=lambda: True,
        check_redis_fn=lambda: True,
    )
    client = TestClient(app)
    response = client.post("/agent/query", json={"prompt": "Summarize the BFSI summit pipeline."})
    assert response.status_code == 200
    body = response.json()
    assert body["provider"] == "stub"
    assert "Summarize" in body["answer"] or "stub" in body["answer"]


def test_agent_query_uses_llm_client() -> None:
    llm = MagicMock(spec=LlmClient)
    llm.complete.return_value = LlmCompletion(
        content="Pipeline looks healthy.",
        model="gpt-4o-mini",
        provider="openai-compatible",
    )

    app = create_app(
        settings=Settings(environment="test", llm_api_key="test-key"),
        check_postgres_fn=lambda: True,
        check_redis_fn=lambda: True,
        llm_client=llm,
    )
    client = TestClient(app)
    response = client.post("/agent/query", json={"prompt": "Status?"})
    assert response.status_code == 200
    assert response.json()["answer"] == "Pipeline looks healthy."
    llm.complete.assert_called_once()


def test_submit_agent_job_returns_queued() -> None:
    app = create_app(
        settings=Settings(environment="test"),
        check_postgres_fn=lambda: True,
        check_redis_fn=lambda: True,
    )
    client = TestClient(app)

    with patch("app.routes.agent.execute_agent_job") as mock_task:
        mock_task.delay.return_value = MagicMock(id="job-123")
        submit = client.post(
            "/agent/jobs",
            json={"task_type": "ScanMarketSignals", "payload": {"sector": "BFSI"}},
        )

    assert submit.status_code == 202
    assert submit.json() == {"job_id": "job-123", "status": "queued"}


def test_get_agent_job_returns_completed_result() -> None:
    app = create_app(
        settings=Settings(environment="test"),
        check_postgres_fn=lambda: True,
        check_redis_fn=lambda: True,
    )
    client = TestClient(app)

    with patch("app.routes.agent.AsyncResult") as mock_async_result:
        mock_result = MagicMock()
        mock_result.state = "SUCCESS"
        mock_result.result = {
            "task_type": "ScanMarketSignals",
            "status": "completed",
            "output": "Stub processor — replace in feature work orders",
        }
        mock_async_result.return_value = mock_result

        status = client.get("/agent/jobs/job-123")

    assert status.status_code == 200
    body = status.json()
    assert body["status"] == "completed"
    assert body["result"]["task_type"] == "ScanMarketSignals"


def test_knowledge_query_returns_engine_response() -> None:
    app = create_app(
        settings=Settings(environment="test"),
        check_postgres_fn=lambda: True,
        check_redis_fn=lambda: True,
    )
    app.state.postgres_pool = MagicMock()
    client = TestClient(app)

    with patch("app.routes.agent.RAGQueryEngine") as mock_engine_cls:
        mock_engine = MagicMock()
        mock_engine.query.return_value = MagicMock(
            answer="The summit focused on AI.",
            citations=[],
            session_id="session-1",
            empty=False,
            ambiguous=False,
            model="gpt-4o-mini",
            provider="openai-compatible",
        )
        mock_engine_cls.return_value = mock_engine

        response = client.post(
            "/agent/knowledge-query",
            json={"query": "What was discussed?", "session_id": "session-1", "user_id": "user-1"},
        )

    assert response.status_code == 200
    assert response.json()["answer"] == "The summit focused on AI."
    mock_engine.close.assert_called_once()
