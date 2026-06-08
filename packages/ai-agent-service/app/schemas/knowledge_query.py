"""Knowledge query request/response models."""

from pydantic import BaseModel, Field


class KnowledgeQueryCitation(BaseModel):
    memory_item_id: str
    title: str
    score: float


class KnowledgeQueryRequest(BaseModel):
    query: str = Field(min_length=1, max_length=8_000)
    session_id: str | None = Field(default=None, max_length=128)
    user_id: str | None = Field(default=None, max_length=128)


class KnowledgeQueryResponse(BaseModel):
    answer: str
    citations: list[KnowledgeQueryCitation]
    session_id: str
    empty: bool = False
    ambiguous: bool = False
    model: str
    provider: str
