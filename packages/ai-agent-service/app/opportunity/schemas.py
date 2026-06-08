"""Opportunity engine data models."""

from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class SignalRecord:
    source: str
    external_id: str
    title: str
    body: str | None
    vertical: str | None
    observed_at: str


@dataclass(frozen=True)
class SignalSourceStatus:
    slug: str
    healthy: bool
    last_error: str | None
    signal_count: int


@dataclass(frozen=True)
class GraphContext:
    active_verticals: list[str]
    recent_events: list[str]
    sponsor_activity_summary: str


@dataclass(frozen=True)
class OpportunityCandidate:
    title: str
    vertical: str | None
    summary: str
    confidence: float
    recommended_action: str
    signal_ids: list[str]
    duplicate_of_opportunity_id: str | None = None


@dataclass(frozen=True)
class ActiveOpportunitySummary:
    id: str
    title: str
    vertical: str | None
    confidence: float | None
    linked_signal_ids: list[str]
