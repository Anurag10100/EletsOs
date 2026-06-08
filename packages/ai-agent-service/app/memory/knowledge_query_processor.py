"""Async knowledge query processing for Celery jobs."""

from typing import Any

from psycopg_pool import ConnectionPool

from app.config import Settings
from app.infra.api_server_client import ApiServerClient
from app.llm.client import LlmClient
from app.memory.rag_query_engine import RAGQueryEngine


class KnowledgeQueryProcessor:
    """Runs knowledge queries and posts results back to the API Server."""

    def __init__(self, settings: Settings, pool: ConnectionPool, llm: LlmClient) -> None:
        self._engine = RAGQueryEngine(settings, pool, llm)
        self._api = ApiServerClient(settings)

    def close(self) -> None:
        self._engine.close()
        self._api.close()

    def run(self, job_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        query = str(payload.get("query") or "").strip()
        if not query:
            raise ValueError("query is required")

        response = self._engine.query(
            query=query,
            session_id=payload.get("sessionId") or payload.get("session_id"),
            user_id=payload.get("userId") or payload.get("user_id"),
        )

        result = {
            "resultType": "KnowledgeQueryResult",
            "jobId": job_id,
            "userId": payload.get("userId") or payload.get("user_id"),
            "sessionId": response.session_id,
            "status": "ready",
            "answer": response.answer,
            "empty": response.empty,
            "ambiguous": response.ambiguous,
            "model": response.model,
            "provider": response.provider,
            "citations": [
                {
                    "memoryItemId": citation.memory_item_id,
                    "title": citation.title,
                    "score": citation.score,
                }
                for citation in response.citations
            ],
        }
        self._api.post_knowledge_query_result(result)
        return result

    def post_failure(self, job_id: str, payload: dict[str, Any], error: str) -> None:
        user_id = payload.get("userId") or payload.get("user_id")
        if not user_id:
            return
        self._api.post_knowledge_query_result(
            {
                "resultType": "KnowledgeQueryResult",
                "jobId": job_id,
                "userId": user_id,
                "sessionId": payload.get("sessionId") or payload.get("session_id"),
                "status": "failed",
                "error": error,
                "answer": "Knowledge query processing failed.",
                "citations": [],
                "empty": True,
                "ambiguous": False,
            }
        )
