"""Redis-backed session context for follow-up knowledge queries."""

import json
from dataclasses import dataclass
from typing import Any
from uuid import uuid4

import redis

from app.config import Settings


@dataclass(frozen=True)
class SessionExchange:
    query: str
    answer: str
    citation_ids: list[str]


class KnowledgeSessionStore:
    """Stores prior query/answer exchanges keyed by session ID."""

    def __init__(self, settings: Settings, client: redis.Redis | None = None) -> None:
        self._settings = settings
        self._client = client or redis.from_url(settings.redis_url)

    def close(self) -> None:
        self._client.close()

    def _key(self, session_id: str) -> str:
        return f"knowledge:session:{session_id}"

    def ensure_session(self, session_id: str | None) -> str:
        return session_id or str(uuid4())

    def load_exchanges(self, session_id: str) -> list[SessionExchange]:
        raw = self._client.get(self._key(session_id))
        if not raw:
            return []
        payload = json.loads(raw)
        exchanges = payload.get("exchanges", [])
        result: list[SessionExchange] = []
        for item in exchanges:
            if not isinstance(item, dict):
                continue
            query = item.get("query")
            answer = item.get("answer")
            if isinstance(query, str) and isinstance(answer, str):
                citation_ids = item.get("citationIds") or item.get("citation_ids") or []
                ids = [str(value) for value in citation_ids] if isinstance(citation_ids, list) else []
                result.append(SessionExchange(query=query, answer=answer, citation_ids=ids))
        return result

    def append_exchange(
        self,
        session_id: str,
        *,
        query: str,
        answer: str,
        citation_ids: list[str],
    ) -> None:
        exchanges = self.load_exchanges(session_id)
        exchanges.append(SessionExchange(query=query, answer=answer, citation_ids=citation_ids))
        trimmed = exchanges[-self._settings.knowledge_session_max_exchanges :]
        payload: dict[str, Any] = {
            "exchanges": [
                {
                    "query": item.query,
                    "answer": item.answer,
                    "citationIds": item.citation_ids,
                }
                for item in trimmed
            ]
        }
        self._client.setex(
            self._key(session_id),
            self._settings.knowledge_session_ttl_seconds,
            json.dumps(payload),
        )
