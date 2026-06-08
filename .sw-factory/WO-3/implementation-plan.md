<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-3

**Work Order:** WO-3 — Scaffold API Server — Base Application & Middleware
**Created At (UTC):** 2026-06-08

## Summary

WO-3 turns the WO-1 API Server placeholder into the runtime foundation defined by the API Server blueprint: an Express application with versioned `/api/v1/` routing, PostgreSQL/Neo4j/Redis client initialization, request logging and structured global error handling, an enhanced `GET /health`, and an `/internal/` namespace gated to private-network callers. Domain feature routes, authentication middleware, and WebSocket setup are explicitly deferred to later work orders.

## Code Reuse And Package Structure

Reuse the existing `@eletsos/api-server` package layout (`src/config/env.ts`, `src/app.ts`, `src/index.ts`, Vitest + Supertest setup) and align Redis conventions with WO-2 (`REDIS_URL` for queue DB 0, `REDIS_CACHE_URL` for cache/pub-sub DB 1).

Files created or modified:

- `package.json` — add `pg`, `neo4j-driver`, `ioredis`, `pino`, `pino-http`
- `src/config/env.ts` — extend with `REDIS_CACHE_URL`, `INTERNAL_ALLOWED_CIDRS`
- `src/infra/postgres.ts` — `createPostgresPool`, `checkPostgres`
- `src/infra/neo4j.ts` — `createNeo4jDriver`, `checkNeo4j`, `closeNeo4j`
- `src/infra/redis.ts` — `createRedisClients`, `closeRedisClients`
- `src/errors/AppError.ts` — typed HTTP errors
- `src/middleware/requestLogger.ts` — pino-http request logging
- `src/middleware/errorHandler.ts` — JSON error envelope + 404 handler
- `src/middleware/internalOnly.ts` — CIDR check for `/internal/*`
- `src/routes/health.ts` — `GET /health` with dependency status
- `src/routes/api/v1/index.ts` — versioned router stub (`GET /api/v1/status`)
- `src/routes/internal/index.ts` — internal router stub (`GET /internal/health`)
- `src/app.ts` — wire middleware, routers, error handling; accept injected infra deps
- `src/index.ts` — bootstrap infra, listen, graceful shutdown
- `src/app.test.ts`, `src/middleware/internalOnly.test.ts`, `src/middleware/errorHandler.test.ts`
- `.env.example` — new env vars

## Components And Flow

Inbound HTTP requests hit Express in order: `pino-http` logging → JSON body parser → `/health` → `/api/v1/*` public API → `/internal/*` (private-network gate) → 404 → global error handler.

`createApp(deps)` receives initialized clients so tests inject mocks without live databases. `index.ts` owns connection lifecycle: create pools/drivers on startup, `close()` on SIGINT/SIGTERM.

Error contract (all non-2xx JSON responses):

```json
{ "error": { "code": "NOT_FOUND", "message": "..." } }
```

## Steps

1. Add dependencies and extend `env.ts`.
2. Implement infra modules (postgres, neo4j, redis).
3. Add `AppError`, logging, error, and internal-network middleware.
4. Add health, `/api/v1`, and `/internal` routers.
5. Refactor `app.ts` and `index.ts` to wire everything with graceful shutdown.
6. Update tests; run lint/typecheck/test/build.

## Testing

- **Unit:** middleware tests for internal CIDR gate and error JSON shape; app tests with mock infra for `/health`, `/api/v1/status`, `/internal/health` (allowed IP), and internal 403 from public IP.
- **Commands:** `npm run lint --workspace @eletsos/api-server`, `npm run typecheck --workspace @eletsos/api-server`, `npm test --workspace @eletsos/api-server`, `npm run build --workspace @eletsos/api-server`.
- **Integration:** live DB connectivity verified only when Docker stack is running; not required for unit test pass.
