"""Celery application bootstrap for background intelligence jobs."""

from celery import Celery
from celery.schedules import schedule

from app.config import get_settings

settings = get_settings()

celery_app = Celery(
    "eletsos-ai-agent",
    broker=settings.redis_url,
    backend=settings.redis_url,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    task_acks_late=True,
    task_default_queue="agent:jobs",
    task_routes={
        "agent.execute_job": {"queue": "agent:jobs"},
        "agent.scan_market_signals": {"queue": "agent:jobs"},
        "agent.score_sponsors": {"queue": "agent:jobs"},
        "agent.generate_executive_briefing": {"queue": "agent:jobs"},
        "agent.generate_strategic_recommendations": {"queue": "agent:jobs"},
    },
    beat_schedule={
        "scan-market-signals": {
            "task": "agent.scan_market_signals",
            "schedule": schedule(run_every=settings.signal_scan_interval_seconds),
        },
        "score-sponsors": {
            "task": "agent.score_sponsors",
            "schedule": schedule(run_every=settings.sponsor_score_interval_seconds),
        },
        "generate-executive-briefing": {
            "task": "agent.generate_executive_briefing",
            "schedule": schedule(run_every=settings.executive_briefing_interval_seconds),
        },
        "generate-strategic-recommendations": {
            "task": "agent.generate_strategic_recommendations",
            "schedule": schedule(run_every=settings.strategic_recommendation_interval_seconds),
        },
    },
)

celery_app.autodiscover_tasks(["app.tasks"])
