"""FastAPI dependency providers."""

from functools import lru_cache

from fastapi import Request

from app.config import Settings, get_settings
from app.llm.client import LlmClient


@lru_cache
def cached_settings() -> Settings:
    return get_settings()


def get_app_settings() -> Settings:
    return cached_settings()


def get_llm_client(request: Request) -> LlmClient:
    return request.app.state.llm_client
