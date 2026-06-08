"""Event draft generation schemas."""

from typing import Any

from pydantic import BaseModel, Field


class DraftSectionPayload(BaseModel):
    content: str
    sources: list[str] = Field(default_factory=list)
    generated_at: str | None = None


class EventDraftSectionsReadyPayload(BaseModel):
    result_type: str = "EventDraftSectionsReady"
    job_id: str
    event_draft_id: str
    user_id: str
    status: str = "ready"
    sections: dict[str, dict[str, Any]]
    error: str | None = None


class DraftSectionRegeneratedPayload(BaseModel):
    result_type: str = "DraftSectionRegenerated"
    job_id: str
    event_draft_id: str
    user_id: str
    section: str
    section_data: dict[str, Any]
    status: str = "ready"
    error: str | None = None
