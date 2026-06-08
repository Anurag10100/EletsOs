"""Background intelligence tasks executed by the Celery worker."""

from app.config import get_settings
from app.infra.postgres import close_postgres_pool, create_postgres_pool
from app.llm.client import LlmClient
from app.memory.knowledge_query_processor import KnowledgeQueryProcessor
from app.memory.processor import MemoryProcessor
from app.events.draft_generator import EventDraftGenerator
from app.events.section_regenerator import DraftSectionRegenerator
from app.opportunity.scan_processor import ScanProcessor
from app.apm.status_report_generator import StatusReportGenerator
from app.portfolio.briefing_generator import BriefingGenerator
from app.portfolio.strategic_recommendation import StrategicRecommendationGenerator
from app.worker import celery_app

MEMORY_TASK_TYPES = {"ProcessMemoryItem", "TranscribeRecording", "SummarizeMemoryItem", "KnowledgeQuery"}
OPPORTUNITY_TASK_TYPES = {"ScanMarketSignals"}
EVENT_DRAFT_TASK_TYPES = {"GenerateEventDraft", "RegenerateDraftSection"}
STATUS_REPORT_TASK_TYPES = {"GenerateStatusReport"}
BRIEFING_TASK_TYPES = {"GenerateExecutiveBriefing", "GenerateStrategicRecommendations"}


def _run_generate_event_draft(self, payload: dict) -> dict:
    settings = get_settings()
    pool = create_postgres_pool(settings.database_read_url)
    llm = LlmClient(settings)
    generator = EventDraftGenerator(settings, pool, llm)
    job_id = self.request.id or "unknown"

    try:
        return generator.generate(job_id, payload)
    except Exception as exc:
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
    finally:
        generator.close()
        close_postgres_pool(pool)


def _run_generate_executive_briefing(self, payload: dict) -> dict:
    settings = get_settings()
    generator = BriefingGenerator(settings)
    job_id = self.request.id or "unknown"

    try:
        return generator.generate(job_id, payload)
    except Exception as exc:
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
    finally:
        generator.close()


def _run_generate_strategic_recommendations(self, payload: dict) -> dict:
    settings = get_settings()
    generator = StrategicRecommendationGenerator(settings)
    job_id = self.request.id or "unknown"

    try:
        return generator.generate(job_id, payload)
    except Exception as exc:
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
    finally:
        generator.close()


def _run_generate_status_report(self, payload: dict) -> dict:
    settings = get_settings()
    generator = StatusReportGenerator(settings)
    job_id = self.request.id or "unknown"

    try:
        return generator.generate(job_id, payload)
    except Exception as exc:
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
    finally:
        generator.close()


def _run_regenerate_draft_section(self, payload: dict) -> dict:
    settings = get_settings()
    pool = create_postgres_pool(settings.database_read_url)
    llm = LlmClient(settings)
    regenerator = DraftSectionRegenerator(settings, pool, llm)
    job_id = self.request.id or "unknown"

    try:
        return regenerator.regenerate(job_id, payload)
    except Exception as exc:
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
    finally:
        regenerator.close()
        close_postgres_pool(pool)


def _run_scan_market_signals(self, payload: dict) -> dict:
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


def _run_knowledge_query(self, payload: dict) -> dict:
    settings = get_settings()
    pool = create_postgres_pool(settings.database_read_url)
    llm = LlmClient(settings)
    processor = KnowledgeQueryProcessor(settings, pool, llm)
    job_id = self.request.id or "unknown"

    try:
        result = processor.run(job_id, payload)
        return {
            "task_type": "KnowledgeQuery",
            "status": "completed",
            "job_id": self.request.id,
            "output": result,
        }
    except Exception as exc:
        processor.post_failure(job_id, payload, str(exc))
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
    finally:
        processor.close()
        llm.close()
        close_postgres_pool(pool)


@celery_app.task(name="agent.execute_job", bind=True, max_retries=3, default_retry_delay=5)
def execute_agent_job(self, task_type: str, payload: dict) -> dict:
    """Process a queued intelligence job and callback results to the API Server."""
    if task_type == "KnowledgeQuery":
        return _run_knowledge_query(self, payload)

    if task_type == "ScanMarketSignals":
        return _run_scan_market_signals(self, payload)

    if task_type == "GenerateEventDraft":
        return _run_generate_event_draft(self, payload)

    if task_type == "RegenerateDraftSection":
        return _run_regenerate_draft_section(self, payload)

    if task_type == "GenerateStatusReport":
        return _run_generate_status_report(self, payload)

    if task_type == "GenerateExecutiveBriefing":
        return _run_generate_executive_briefing(self, payload)

    if task_type == "GenerateStrategicRecommendations":
        return _run_generate_strategic_recommendations(self, payload)

    settings = get_settings()
    processor = MemoryProcessor(settings)

    try:
        if task_type == "ProcessMemoryItem":
            result = processor.process_memory_item(self.request.id or "unknown", payload)
        elif task_type == "TranscribeRecording":
            result = processor.transcribe_recording(self.request.id or "unknown", payload)
        elif task_type == "SummarizeMemoryItem":
            result = processor.process_memory_item(self.request.id or "unknown", payload)
        else:
            processor.close()
            return {
                "task_type": task_type,
                "status": "completed",
                "job_id": self.request.id,
                "output": "Unsupported task type in WO-14",
                "payload": payload,
            }

        processor.close()
        return {
            "task_type": task_type,
            "status": "completed",
            "job_id": self.request.id,
            "output": result,
        }
    except Exception as exc:
        processor.post_failure(
            job_id=self.request.id or "unknown",
            task_type=task_type,
            payload=payload,
            error=str(exc),
        )
        processor.close()
        if task_type in MEMORY_TASK_TYPES and self.request.retries < self.max_retries:
            raise self.retry(exc=exc) from exc
        raise
