"""Request and response models for agent HTTP endpoints."""

from typing import Any

from pydantic import BaseModel, Field


class AgentQueryRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=32_000)
    system: str | None = Field(default=None, max_length=8_000)
    model: str | None = None


class AgentQueryResponse(BaseModel):
    answer: str
    model: str
    provider: str


class AgentJobSubmitRequest(BaseModel):
    task_type: str = Field(min_length=1, max_length=128)
    payload: dict[str, Any] = Field(default_factory=dict)


class AgentJobSubmitResponse(BaseModel):
    job_id: str
    status: str


class AgentJobStatusResponse(BaseModel):
    job_id: str
    status: str
    result: dict[str, Any] | None = None
    error: str | None = None
