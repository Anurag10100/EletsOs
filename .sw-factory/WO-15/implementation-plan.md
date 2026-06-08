# Implementation Plan: WO-15

**Work Order:** WO-15 — Organizational Memory — Knowledge Query Interface
**Created At (UTC):** 2026-06-08T06:05:20Z

## Summary

Deliver the natural-language “ask anything” interface for Organizational Memory: RAG retrieval in the AI Agent Service, a sync-with-async-fallback query API on the API Server, Redis session context for follow-ups, and a client query UI with citations and loading states.

## Code Reuse And Package Structure

**Reuse**
- `memoryProcessingService.ts` — agent job dispatch pattern
- `agentResults.ts` — internal callback shape
- `notificationService.ts` — WebSocket fan-out via Redis pub/sub
- `EmbeddingService`, `memory_item_embeddings` + pgvector join in AI Agent
- `ContentLibraryPage` — page layout and empty-state patterns

**Created / modified**
- AI Agent: `rag_query_engine.py`, `session_store.py`, `knowledge_query_processor.py`, `/agent/knowledge-query`, `KnowledgeQuery` Celery task
- API Server: `knowledgeQueryService.ts`, `knowledgeQueryResultService.ts`, `POST /api/v1/memory/query`, `POST /internal/knowledge-query-results`
- Client: `KnowledgeQueryPage.tsx`, `/library/ask` route, `submitKnowledgeQuery` API helper

## Components And Flow

1. Client posts `{ query, sessionId? }` → `POST /api/v1/memory/query`
2. API Server calls AI Agent `POST /agent/knowledge-query` with timeout
3. On timeout → dispatch `KnowledgeQuery` job via `/agent/jobs`; return `{ mode: 'async', jobId, sessionId }`
4. Celery worker runs `RAGQueryEngine`, callbacks `/internal/knowledge-query-results`
5. API Server publishes `knowledge_query_ready` notification → WebSocket to client
6. Sync path returns answer + citations immediately

## Steps

1. **AI Agent RAG + session** — `RAGQueryEngine`, Redis `KnowledgeSessionStore`, schemas
2. **AI Agent routes + Celery** — `/agent/knowledge-query`, `KnowledgeQuery` in `execute_agent_job`
3. **API Server query + callback** — sync service, internal results handler, notifications
4. **Client query UI** — `/library/ask`, session storage, citations, async notification handling
5. **Tests + artifacts** — unit/route tests across three packages; MCP status sync

## Testing

- `packages/ai-agent-service`: `pytest tests/test_rag_query_engine.py tests/test_agent_routes.py tests/test_intelligence_task.py`
- `packages/api-server`: `npm test` (memory query + internal callback suites)
- `packages/client-app`: `npm test` (`KnowledgeQueryPage.test.tsx`)
