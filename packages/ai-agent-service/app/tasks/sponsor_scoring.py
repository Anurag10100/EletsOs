"""Nightly sponsor scoring Celery task."""

from app.config import get_settings
from app.revenue.sponsor_scoring import SponsorScoringProcessor
from app.worker import celery_app


@celery_app.task(name="agent.score_sponsors", bind=True, max_retries=2, default_retry_delay=60)
def score_sponsors(self) -> dict:
    """Celery beat task: score sponsor organizations."""
    settings = get_settings()
    processor = SponsorScoringProcessor(settings)
    job_id = self.request.id or "unknown"

    try:
        return processor.run(job_id)
    except Exception as exc:
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
    finally:
        processor.close()
