<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-5

**Work Order:** WO-5 — Scaffold AI Agent Service — FastAPI, Celery & LLM Client
**Created At (UTC):** 2026-06-08

## Summary

WO-5 turns the WO-1 AI Agent Service placeholder into a runnable intelligence scaffold: FastAPI with `/agent/query` (sync LLM) and `/agent/jobs` (async Celery enqueue + status), an OpenAI-compatible LLM client, PostgreSQL read pool for future RAG, Celery task registration with a stub processor, and enhanced `/health` with dependency checks. Real RAG pipelines, domain tasks (TranscribeRecording, GenerateEventDraft, etc.), and provider-specific logic ship in later feature work orders.

## Code Reuse And Package Structure

Extend existing `packages/ai-agent-service` (`app/config.py`, `app/main.py`, `app/worker.py`, Vitest-style pytest setup). Align Redis/Postgres env keys with WO-1/WO-2.

Created/modified:

- `pyproject.toml` — add `httpx`, `psycopg[binary,pool]`
- `app/infra/postgres.py` — read pool + health check
- `app/infra/redis.py` — ping helper
- `app/llm/client.py` — OpenAI-compatible chat completions client
- `app/schemas/agent.py` — request/response models
- `app/routes/health.py`, `app/routes/agent.py`
- `app/dependencies.py` — inject settings, pool, LLM client
- `app/tasks/intelligence.py` — stub Celery task
- `app/worker.py` — autodiscover tasks, queue config
- `app/main.py` — lifespan, router wiring, error envelope
- Tests: LLM client (mocked httpx), agent routes, health, Celery task unit test
- `docker-compose.yml` — healthcheck on `ai-agent-service` if missing

## Steps

1. Dependencies + infra modules (postgres pool, redis ping).
2. LLM client with httpx + stub mode when API key absent.
3. Agent routes (`POST /agent/query`, `POST /agent/jobs`, `GET /agent/jobs/{job_id}`).
4. Celery stub task + worker autodiscover.
5. Wire FastAPI lifespan, tests, ruff/pytest verify.

## Testing

- Unit: LLM client mocked httpx; agent query/jobs via TestClient with injected deps; health checks with mocked infra; Celery task callable in eager mode.
- Commands: `ruff check .`, `pytest` in `packages/ai-agent-service`.
