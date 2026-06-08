"""Periodic opportunity signal scanning tasks."""

from app.config import get_settings
from app.infra.postgres import close_postgres_pool, create_postgres_pool
from app.opportunity.scan_processor import ScanProcessor
from app.worker import celery_app


@celery_app.task(name="agent.scan_market_signals", bind=True, max_retries=2, default_retry_delay=30)
def scan_market_signals(self) -> dict:
    """Celery beat task: scan enabled sources and generate opportunities."""
    settings = get_settings()
    pool = create_postgres_pool(settings.database_read_url)
    processor = ScanProcessor(settings, pool)
    job_id = self.request.id or "unknown"

    try:
        return processor.run(job_id)
    except Exception as exc:
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
    finally:
        processor.close()
        close_postgres_pool(pool)
