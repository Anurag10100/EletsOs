"""Generate vector embeddings for memory item text."""

import hashlib
import math
from dataclasses import dataclass

import httpx

from app.config import Settings

EMBEDDING_DIMENSIONS = 1536


@dataclass(frozen=True)
class EmbeddingChunk:
    chunk_index: int
    embedding: list[float]


class EmbeddingService:
    """OpenAI-compatible embedding generation with deterministic stub fallback."""

    def __init__(self, settings: Settings, http_client: httpx.Client | None = None) -> None:
        self._settings = settings
        self._http = http_client or httpx.Client(timeout=60.0)

    def close(self) -> None:
        self._http.close()

    def embed_text(self, text: str, *, chunk_index: int = 0) -> EmbeddingChunk:
        normalized = text.strip()
        if not normalized:
            return EmbeddingChunk(chunk_index=chunk_index, embedding=[0.0] * EMBEDDING_DIMENSIONS)

        if not self._settings.llm_api_key.strip():
            return EmbeddingChunk(
                chunk_index=chunk_index,
                embedding=self._stub_embedding(normalized),
            )

        response = self._http.post(
            f"{self._settings.llm_api_base.rstrip('/')}/embeddings",
            headers={
                "Authorization": f"Bearer {self._settings.llm_api_key}",
                "Content-Type": "application/json",
            },
            json={"model": self._settings.embedding_model, "input": normalized},
        )
        if response.status_code >= 400:
            return EmbeddingChunk(
                chunk_index=chunk_index,
                embedding=self._stub_embedding(normalized),
            )

        payload = response.json()
        vector = payload["data"][0]["embedding"]
        return EmbeddingChunk(chunk_index=chunk_index, embedding=vector)

    def embed_document(self, text: str) -> list[EmbeddingChunk]:
        """Embed a document as a single chunk (WO-14 baseline)."""
        return [self.embed_text(text, chunk_index=0)]

    @staticmethod
    def _stub_embedding(text: str) -> list[float]:
        digest = hashlib.sha256(text.encode("utf-8")).digest()
        values: list[float] = []
        while len(values) < EMBEDDING_DIMENSIONS:
            for byte in digest:
                values.append((byte / 255.0) * 2 - 1)
                if len(values) >= EMBEDDING_DIMENSIONS:
                    break
            digest = hashlib.sha256(digest).digest()

        norm = math.sqrt(sum(value * value for value in values)) or 1.0
        return [value / norm for value in values]
