<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-1

**Work Order:** WO-1 — Set Up Project Repository & Infrastructure
**Created At (UTC):** 2026-06-07

## Summary

WO-1 establishes the EletsOS monorepo foundation that every other work order builds on: an npm-workspaces monorepo containing the four service packages (`api-server`, `client-app`, `ai-agent-service`, `integration-worker`), a Docker Compose stack running all four services plus PostgreSQL (with pgvector), Neo4j, and Redis for local development, per-service environment variable schemas with `.env.example` files, shared linting/formatting/type-check tooling (ESLint + Prettier + TypeScript for Node/React, Ruff for Python), a CI pipeline that lints, type-checks, and tests on push, and a README with local setup instructions. Application code is intentionally minimal scaffolding only — real per-service application code is delivered by WO-3 through WO-6.

## Code Reuse And Package Structure

No existing application code exists in the repository (only the `software-factory` skill under `.agents/`). This work order creates the foundation, so there is nothing to reuse; instead it must establish the conventions that later work orders follow. Stack choices are fixed by the Technical Requirements (React frontend, Node.js API, Python AI/data layer) and the container blueprints (API Server = Node.js + Docker; Client App = React + Vite static bundle; AI Agent Service = Python FastAPI + Celery; Integration Worker = Node.js + BullMQ; Data Layer = Neo4j + PostgreSQL/pgvector + Redis).

Files and directories created by this plan, grouped by layer:

Root workspace tooling:
- `package.json` — npm workspaces root, shared scripts (`lint`, `typecheck`, `test`, `format`) that fan out to packages
- `package-lock.json` — generated lockfile
- `tsconfig.base.json` — shared TypeScript compiler options inherited by Node/React packages
- `eslint.config.mjs` — shared flat-config ESLint for all TS/TSX packages
- `.prettierrc.json`, `.prettierignore` — shared formatting config
- `.editorconfig`, `.nvmrc`, `.gitignore`, `.dockerignore`

Local infrastructure:
- `docker-compose.yml` — postgres (pgvector image), neo4j, redis, api-server, client-app, ai-agent-service, integration-worker
- `infra/postgres/init/00-extensions.sql` — enables `vector` and `pgcrypto` extensions on first boot (extension enablement only; table DDL is WO-2)

Node/React packages (`packages/api-server`, `packages/client-app`, `packages/integration-worker`):
- `package.json`, `tsconfig.json`, `Dockerfile`, `.dockerignore`, `.env.example`, `src/` placeholder entry, `src/config/env.ts` (typed env loader), one smoke test
- `packages/client-app` additionally: `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `nginx.conf` (static serving for the container)

Python package (`packages/ai-agent-service`):
- `pyproject.toml` (FastAPI, Celery, Ruff, pytest deps + Ruff config), `Dockerfile`, `.dockerignore`, `.env.example`, `app/` minimal FastAPI app with `/health`, `app/config.py` (pydantic settings), `tests/test_health.py`

CI:
- `.github/workflows/ci.yml` — Node matrix job (install, lint, typecheck, test, build) and Python job (Ruff, pytest)

Docs:
- `README.md` — architecture overview, prerequisites, `docker compose up` quickstart, per-service dev commands

## Components And Flow

WO-1 does not implement blueprint runtime components (those are WO-3 through WO-8). It provisions the container boundaries the blueprints define and the wiring between them:

- **Service-to-datastore topology** (from Data Layer blueprint): `api-server` connects to PostgreSQL (primary), Neo4j (Bolt), Redis; `ai-agent-service` connects to PostgreSQL (read path) and Redis (Celery broker); `integration-worker` connects to PostgreSQL and Redis. Docker Compose encodes these via service `depends_on` and environment variables.
- **Env contract**: each service reads connection strings/secrets from environment variables. A typed loader (`src/config/env.ts` for Node, `app/config.py` for Python) centralizes parsing and fail-fast validation so later work orders extend one schema rather than scattering `process.env` reads.
- **Health endpoints**: `api-server` and `ai-agent-service` expose `GET /health` returning `{ status: "ok" }` so Compose healthchecks and CI smoke tests have a stable contract. `integration-worker` logs a ready line (it is a worker, not an HTTP server at this stage; its webhook server arrives in WO-6).

Env loader interface (Node, shared shape per service):
```ts
export interface AppEnv { NODE_ENV: string; /* service-specific fields */ }
export function loadEnv(): AppEnv
```

## Steps

1. **Root workspace** — create `package.json` (workspaces: `packages/*`), `tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `.editorconfig`, `.nvmrc`, `.gitignore`, `.dockerignore`.
2. **api-server package** — `package.json`, `tsconfig.json`, `src/config/env.ts`, `src/index.ts` (minimal HTTP server with `/health`), `src/index.test.ts`, `Dockerfile`, `.env.example`.
3. **integration-worker package** — `package.json`, `tsconfig.json`, `src/config/env.ts`, `src/index.ts` (worker bootstrap that logs ready + validates env), smoke test, `Dockerfile`, `.env.example`.
4. **client-app package** — Vite + React scaffold: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, env example, `Dockerfile` (build + nginx static serve), `nginx.conf`.
5. **ai-agent-service package** — `pyproject.toml` (with Ruff + pytest config), `app/config.py`, `app/main.py` (FastAPI `/health`), `app/worker.py` (Celery app bootstrap), `tests/test_health.py`, `Dockerfile`, `.env.example`.
6. **Docker Compose** — `docker-compose.yml` for the 7 services with healthchecks, volumes, and a shared network; `infra/postgres/init/00-extensions.sql`.
7. **CI** — `.github/workflows/ci.yml` with Node and Python jobs.
8. **README** — setup and run instructions.
9. **Verify** — `npm install`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`; Python `ruff check` + `pytest` in a venv.

## Testing

- **Node**: each TS service ships a smoke test (Vitest) asserting the env loader validates and the health/bootstrap behaves. Commands: `npm install`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` at repo root (fan out across workspaces).
- **Python**: `packages/ai-agent-service` ships `tests/test_health.py` using FastAPI `TestClient` asserting `GET /health` returns 200 `{ "status": "ok" }`. Commands (in a venv): `pip install -e '.[dev]'`, `ruff check .`, `pytest`.
- **Compose**: `docker compose config` validates the compose file syntax. Actually launching the stack (`docker compose up`) requires a Docker daemon, which is not available in this execution environment — covered as a checklist `[SKIP]` with reason; CI and the README document the run path.
