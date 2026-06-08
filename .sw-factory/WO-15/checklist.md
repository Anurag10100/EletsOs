# WO-15 Checklist

- [x] `RAGQueryEngine` — pgvector retrieval, LLM synthesis, empty/ambiguous handling
- [x] `KnowledgeSessionStore` — Redis session exchanges with TTL
- [x] `POST /agent/knowledge-query` — synchronous query endpoint
- [x] `KnowledgeQuery` Celery task + internal callback
- [x] `POST /api/v1/memory/query` — sync with async fallback
- [x] `POST /internal/knowledge-query-results` — notification delivery
- [x] Client `/library/ask` — query UI, loading, citations, follow-up session
- [x] Automated tests (AI agent, API server, client)
- [x] 8090 MCP status synced to `completed`
