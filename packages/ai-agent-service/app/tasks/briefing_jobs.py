"""Periodic executive briefing and strategic recommendation tasks."""

from app.config import get_settings
from app.portfolio.briefing_generator import BriefingGenerator
from app.portfolio.strategic_recommendation import StrategicRecommendationGenerator
from app.worker import celery_app


@celery_app.task(name="agent.generate_executive_briefing", bind=True, max_retries=2, default_retry_delay=30)
def generate_executive_briefing(self) -> dict:
    """Celery beat task: generate a scheduled executive briefing."""
    settings = get_settings()
    generator = BriefingGenerator(settings)
    job_id = self.request.id or "unknown"

    try:
        return generator.generate(job_id, {"briefingType": "scheduled"})
    except Exception as exc:
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
    finally:
        generator.close()


@celery_app.task(
    name="agent.generate_strategic_recommendations",
    bind=True,
    max_retries=2,
    default_retry_delay=30,
)
def generate_strategic_recommendations(self) -> dict:
    """Celery beat task: analyze portfolio and create strategic recommendations."""
    settings = get_settings()
    generator = StrategicRecommendationGenerator(settings)
    job_id = self.request.id or "unknown"

    try:
        return generator.generate(job_id, {})
    except Exception as exc:
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
    finally:
        generator.close()
