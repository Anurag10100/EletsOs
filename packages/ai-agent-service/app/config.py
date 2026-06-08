"""Centralized, fail-fast settings for the AI Agent Service.

Later work orders extend this model rather than reading os.environ directly.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration loaded from the environment."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"
    port: int = 8000

    # PostgreSQL read path (operational context + pgvector embeddings).
    database_url: str = "postgresql://eletsos:eletsos@localhost:5432/eletsos"
    database_read_url: str = "postgresql://eletsos:eletsos@localhost:5432/eletsos"

    # Redis (Celery broker + result backend).
    redis_url: str = "redis://localhost:6379/0"

    # LLM provider (OpenAI-compatible interface; key supplied per environment).
    llm_api_base: str = "https://api.openai.com/v1"
    llm_api_key: str = ""
    llm_model: str = "gpt-4o-mini"

    # Embeddings + speech-to-text (OpenAI-compatible endpoints).
    embedding_model: str = "text-embedding-3-small"
    speech_api_base: str = "https://api.openai.com/v1"
    speech_model: str = "whisper-1"

    # API Server callback target for async job results.
    api_server_internal_url: str = "http://localhost:4000"

    # Knowledge query retrieval + session settings.
    knowledge_top_k: int = 5
    knowledge_min_similarity: float = 0.2
    knowledge_ambiguity_threshold: float = 0.55
    knowledge_session_ttl_seconds: int = 3600
    knowledge_session_max_exchanges: int = 6

    # Opportunity engine periodic scanning (seconds between beat runs).
    signal_scan_interval_seconds: int = 21_600

    # Sponsor scoring beat interval (default: nightly).
    sponsor_score_interval_seconds: int = 86_400

    # Executive briefing beat interval (default: daily).
    executive_briefing_interval_seconds: int = 86_400

    # Strategic recommendation beat interval (default: weekly).
    strategic_recommendation_interval_seconds: int = 604_800


def get_settings() -> Settings:
    """Return the resolved settings instance."""
    return Settings()
