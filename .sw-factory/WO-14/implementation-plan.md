<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-14

**Work Order:** WO-14 — Organizational Memory — AI Processing Pipeline
**Created At (UTC):** 2026-06-08

## Summary

WO-14 replaces the WO-13 local processing stub with a real async pipeline: API Server dispatches Celery jobs to the AI Agent Service, workers generate summaries/embeddings (and transcripts for recordings), and post results back via `/internal/agent-results`.

## AI Agent Service

- `memory/embedding_service.py` — OpenAI-compatible embeddings with deterministic stub fallback (1536-dim)
- `memory/summary_service.py` — LLM summarization
- `memory/transcription_service.py` — Whisper-compatible transcription with stub fallback
- `memory/processor.py` — ProcessMemoryItem + TranscribeRecording orchestration
- `infra/api_server_client.py` — POST `/internal/agent-results`
- `tasks/intelligence.py` — routes memory task types with retry + failure callbacks

## API Server

- `memoryProcessingService.ts` — dispatch to `POST /agent/jobs` (replaces BullMQ stub worker)
- `memoryAgentResultService.ts` — apply results, write embeddings, notify users
- `memoryEmbeddingRepository.ts` — pgvector upsert via API Server
- `memoryEventPublisher.ts` — `MemoryItemReady` / `MemoryItemFailed` pub/sub
- `routes/internal/agentResults.ts` — callback handler
- Integration ingestion + uploads enqueue AI processing; retry endpoint for failed items

## Client

- Memory detail retry button for failed processing

## Out of Scope

- Knowledge Query RAG engine (separate WO)
