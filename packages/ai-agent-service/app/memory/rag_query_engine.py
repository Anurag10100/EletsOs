"""Retrieval-augmented knowledge query engine."""

from dataclasses import dataclass

from psycopg_pool import ConnectionPool

from app.config import Settings
from app.llm.client import LlmClient
from app.memory.embedding_service import EmbeddingService
from app.memory.session_store import KnowledgeSessionStore, SessionExchange
from app.schemas.knowledge_query import KnowledgeQueryCitation, KnowledgeQueryResponse


@dataclass(frozen=True)
class RetrievedMemoryItem:
    memory_item_id: str
    title: str
    body: str
    score: float


class RAGQueryEngine:
    """Retrieve memory context, synthesize an answer, and maintain session history."""

    def __init__(
        self,
        settings: Settings,
        pool: ConnectionPool,
        llm: LlmClient,
        sessions: KnowledgeSessionStore | None = None,
        embeddings: EmbeddingService | None = None,
    ) -> None:
        self._settings = settings
        self._pool = pool
        self._llm = llm
        self._sessions = sessions or KnowledgeSessionStore(settings)
        self._embeddings = embeddings or EmbeddingService(settings)

    def close(self) -> None:
        self._sessions.close()
        self._embeddings.close()

    def query(
        self,
        *,
        query: str,
        session_id: str | None,
        user_id: str | None = None,
    ) -> KnowledgeQueryResponse:
        resolved_session = self._sessions.ensure_session(session_id)
        prior = self._sessions.load_exchanges(resolved_session)
        retrieved = self._retrieve(query)

        if not retrieved:
            answer = (
                "No matching records were found in Organizational Memory for this question. "
                "Try refining your query or upload related content to the library."
            )
            self._sessions.append_exchange(
                resolved_session,
                query=query,
                answer=answer,
                citation_ids=[],
            )
            return KnowledgeQueryResponse(
                answer=answer,
                citations=[],
                session_id=resolved_session,
                empty=True,
                ambiguous=False,
                model=self._settings.llm_model,
                provider="rag",
            )

        ambiguous = retrieved[0].score < self._settings.knowledge_ambiguity_threshold
        completion = self._llm.complete(
            self._build_prompt(query, retrieved, prior, ambiguous=ambiguous),
            system=(
                "You answer questions using ONLY the provided organizational memory excerpts. "
                "Cite source titles inline like [Title]. If context is insufficient, say so."
            ),
        )

        citations = [
            KnowledgeQueryCitation(
                memory_item_id=item.memory_item_id,
                title=item.title,
                score=round(item.score, 4),
            )
            for item in retrieved
        ]

        answer = completion.content.strip()
        if ambiguous:
            answer = (
                f"{answer}\n\nNote: The closest matches were only moderately relevant — "
                "try refining your question for a sharper answer."
            )

        self._sessions.append_exchange(
            resolved_session,
            query=query,
            answer=answer,
            citation_ids=[item.memory_item_id for item in retrieved],
        )

        return KnowledgeQueryResponse(
            answer=answer,
            citations=citations,
            session_id=resolved_session,
            empty=False,
            ambiguous=ambiguous,
            model=completion.model,
            provider=completion.provider,
        )

    def _retrieve(self, query: str) -> list[RetrievedMemoryItem]:
        embedding = self._embeddings.embed_text(query).embedding
        vector_literal = f"[{','.join(str(value) for value in embedding)}]"

        with self._pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT mi.id, mi.title,
                       COALESCE(NULLIF(mi.transcript, ''), NULLIF(mi.content, ''), mi.summary, '') AS body,
                       1 - (e.embedding <=> %s::vector) AS score
                FROM memory_item_embeddings e
                JOIN memory_items mi ON mi.id = e.memory_item_id
                WHERE mi.processing_status = 'ready'
                ORDER BY e.embedding <=> %s::vector
                LIMIT %s
                """,
                (vector_literal, vector_literal, self._settings.knowledge_top_k),
            ).fetchall()

        items = [
            RetrievedMemoryItem(
                memory_item_id=str(row["id"]),
                title=str(row["title"]),
                body=str(row["body"] or ""),
                score=float(row["score"]),
            )
            for row in rows
            if float(row["score"]) >= self._settings.knowledge_min_similarity
        ]
        return items

    @staticmethod
    def _build_prompt(
        query: str,
        retrieved: list[RetrievedMemoryItem],
        prior: list[SessionExchange],
        *,
        ambiguous: bool,
    ) -> str:
        history = ""
        if prior:
            history_lines = []
            for exchange in prior[-3:]:
                history_lines.append(f"User: {exchange.query}\nAssistant: {exchange.answer}")
            history = "Prior conversation:\n" + "\n\n".join(history_lines) + "\n\n"

        context_blocks = []
        for index, item in enumerate(retrieved, start=1):
            excerpt = item.body[:4000]
            context_blocks.append(
                f"[{index}] Title: {item.title}\nMemoryItemId: {item.memory_item_id}\n{excerpt}"
            )

        ambiguity_note = (
            "The matches may be weak; answer conservatively and note uncertainty.\n"
            if ambiguous
            else ""
        )

        return (
            f"{history}{ambiguity_note}"
            "Use the excerpts below to answer the user's question.\n\n"
            f"Question: {query}\n\n"
            "Excerpts:\n"
            + "\n\n---\n\n".join(context_blocks)
        )
