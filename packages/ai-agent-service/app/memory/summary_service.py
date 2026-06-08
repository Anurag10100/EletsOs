"""Generate concise summaries for memory items."""

from app.config import Settings
from app.llm.client import LlmClient


class SummaryService:
    """LLM-backed memory item summarization."""

    def __init__(self, settings: Settings, llm: LlmClient | None = None) -> None:
        self._llm = llm or LlmClient(settings)

    def summarize(self, *, title: str, text: str) -> str:
        prompt = (
            "Summarize the following organizational memory item in 2-4 sentences. "
            "Focus on key facts, participants, and decisions.\n\n"
            f"Title: {title}\n\nContent:\n{text[:12000]}"
        )
        completion = self._llm.complete(
            prompt,
            system="You write concise factual summaries for an internal knowledge library.",
        )
        return completion.content.strip()
