"""Memory item processing orchestration for Celery jobs."""

from typing import Any

from app.config import Settings
from app.infra.api_server_client import ApiServerClient
from app.llm.client import LlmClient
from app.memory.embedding_service import EmbeddingService
from app.memory.summary_service import SummaryService
from app.memory.transcription_service import TranscriptionService


def _serialize_embeddings(chunks: list) -> list[dict[str, Any]]:
    return [{"chunkIndex": chunk.chunk_index, "embedding": chunk.embedding} for chunk in chunks]


class MemoryProcessor:
    """Runs ProcessMemoryItem and TranscribeRecording pipelines."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._llm = LlmClient(settings)
        self._summary = SummaryService(settings, self._llm)
        self._embeddings = EmbeddingService(settings)
        self._transcription = TranscriptionService(settings)
        self._api = ApiServerClient(settings)

    def close(self) -> None:
        self._llm.close()
        self._embeddings.close()
        self._transcription.close()
        self._api.close()

    def process_memory_item(self, job_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        memory_item_id = str(payload["memoryItemId"])
        user_id = payload.get("userId")
        title = str(payload.get("title") or "Memory item")
        content = str(payload.get("content") or payload.get("transcript") or "").strip()

        if not content:
            raise ValueError("No text content available to process")

        summary = self._summary.summarize(title=title, text=content)
        embedding_chunks = self._embeddings.embed_document(content)

        result = {
            "resultType": "ProcessMemoryItemResult",
            "jobId": job_id,
            "memoryItemId": memory_item_id,
            "userId": user_id,
            "status": "ready",
            "content": content,
            "transcript": payload.get("transcript"),
            "summary": summary,
            "embeddings": _serialize_embeddings(embedding_chunks),
        }
        self._api.post_agent_result(result)
        return result

    def transcribe_recording(self, job_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        memory_item_id = str(payload["memoryItemId"])
        user_id = payload.get("userId")
        title = str(payload.get("title") or "Recording")
        file_path = payload.get("filePath")
        if not isinstance(file_path, str) or not file_path:
            raise ValueError("filePath is required for transcription")

        transcript = self._transcription.transcribe_file(file_path)
        summary = self._summary.summarize(title=title, text=transcript)
        embedding_chunks = self._embeddings.embed_document(transcript)

        result = {
            "resultType": "TranscriptionResult",
            "jobId": job_id,
            "memoryItemId": memory_item_id,
            "userId": user_id,
            "status": "ready",
            "transcript": transcript,
            "summary": summary,
            "embeddings": _serialize_embeddings(embedding_chunks),
        }
        self._api.post_agent_result(result)
        return result

    def post_failure(
        self,
        *,
        job_id: str,
        task_type: str,
        payload: dict[str, Any],
        error: str,
    ) -> None:
        memory_item_id = str(payload.get("memoryItemId") or "")
        if not memory_item_id:
            return

        result_type = (
            "TranscriptionResult" if task_type == "TranscribeRecording" else "ProcessMemoryItemResult"
        )
        self._api.post_agent_result(
            {
                "resultType": result_type,
                "jobId": job_id,
                "memoryItemId": memory_item_id,
                "userId": payload.get("userId"),
                "status": "failed",
                "error": error,
            }
        )
