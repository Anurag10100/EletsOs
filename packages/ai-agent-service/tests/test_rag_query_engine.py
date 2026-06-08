from unittest.mock import MagicMock, patch

from app.config import Settings
from app.llm.client import LlmCompletion
from app.memory.rag_query_engine import RAGQueryEngine
from app.memory.session_store import SessionExchange


def test_query_returns_empty_result_when_no_matches() -> None:
    settings = Settings(environment="test", llm_api_key="")
    pool = MagicMock()
    llm = MagicMock()
    sessions = MagicMock()
    embeddings = MagicMock()

    sessions.ensure_session.return_value = "session-1"
    sessions.load_exchanges.return_value = []

    engine = RAGQueryEngine(settings, pool, llm, sessions=sessions, embeddings=embeddings)
    with patch.object(engine, "_retrieve", return_value=[]):
        response = engine.query(query="What happened at the summit?", session_id=None, user_id="user-1")

    assert response.empty is True
    assert response.citations == []
    assert "No matching records" in response.answer
    sessions.append_exchange.assert_called_once()


def test_query_synthesizes_answer_with_citations() -> None:
    settings = Settings(environment="test", llm_api_key="test-key", knowledge_ambiguity_threshold=0.4)
    pool = MagicMock()
    llm = MagicMock()
    sessions = MagicMock()
    embeddings = MagicMock()

    sessions.ensure_session.return_value = "session-2"
    sessions.load_exchanges.return_value = [
        SessionExchange(query="Earlier?", answer="Earlier answer.", citation_ids=["mem-0"])
    ]
    llm.complete.return_value = LlmCompletion(
        content="The summit focused on digital banking.",
        model="gpt-4o-mini",
        provider="openai-compatible",
    )

    engine = RAGQueryEngine(settings, pool, llm, sessions=sessions, embeddings=embeddings)
    with patch.object(
        engine,
        "_retrieve",
        return_value=[
            MagicMock(
                memory_item_id="mem-1",
                title="Summit notes",
                body="Digital banking was the main theme.",
                score=0.82,
            )
        ],
    ):
        response = engine.query(query="What was the summit theme?", session_id="session-2")

    assert response.empty is False
    assert response.ambiguous is False
    assert len(response.citations) == 1
    assert response.citations[0].memory_item_id == "mem-1"
    llm.complete.assert_called_once()
    prompt = llm.complete.call_args.args[0]
    assert "Prior conversation" in prompt
    assert "Summit notes" in prompt
