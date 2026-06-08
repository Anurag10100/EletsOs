# EletsOS

EletsOS is an operating system for ecosystem businesses — it turns the fragmented
knowledge produced by events, relationships, and commercial activity into a
continuously learning intelligence platform. The product is organized into seven
layers (Ecosystem Graph, Organizational Memory, Opportunity Engine, Event Creation
Engine, Revenue Intelligence Engine, Autonomous Project Manager, and the Decision
Intelligence Layer).

This repository is an npm-workspaces monorepo containing the four runtime services
and the local infrastructure needed to develop them.

## Architecture

| Service              | Stack                         | Role                                                            |
| -------------------- | ----------------------------- | -------------------------------------------------------------- |
| `client-app`         | React + Vite (static bundle)  | Single-page UI for all personas; talks only to the API Server. |
| `api-server`         | Node.js + Express             | Single write authority; REST + WebSocket; business logic.      |
| `ai-agent-service`   | Python + FastAPI + Celery     | Intelligence operations (RAG, scoring, drafts, briefings).     |
| `integration-worker` | Node.js + BullMQ              | OAuth + sync with HubSpot, Gmail, Zoho, WhatsApp, LinkedIn.    |

Datastores (local via Docker Compose):

- **PostgreSQL + pgvector** — operational data and semantic-search embeddings
- **Neo4j** — the Ecosystem Graph (people, organizations, relationships)
- **Redis** — job queues, cache, and WebSocket pub/sub fan-out

## Prerequisites

- Node.js 20+ (see `.nvmrc`) and npm 10+
- Python 3.11+ (for `ai-agent-service`)
- Docker + Docker Compose (for the local stack)

## Quick start (full stack via Docker)

```bash
# From the repo root
docker compose up --build
```

Services once running:

- Client App: http://localhost:5173
- API Server: http://localhost:4000/health
- AI Agent Service: http://localhost:8000/health
- Neo4j Browser: http://localhost:7474
- PostgreSQL: localhost:5432 (user/pass/db: `eletsos`)
- Redis: localhost:6379

Each service reads configuration from environment variables. Copy the per-service
`.env.example` to `.env` when running services outside Compose:

```bash
cp packages/api-server/.env.example packages/api-server/.env
cp packages/client-app/.env.example packages/client-app/.env
cp packages/ai-agent-service/.env.example packages/ai-agent-service/.env
cp packages/integration-worker/.env.example packages/integration-worker/.env
```

## Local development (without Docker)

Install Node workspace dependencies once from the root:

```bash
npm install
```

Run the Node/React quality gates across all workspaces:

```bash
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm test            # Vitest
npm run build       # production builds
npm run format      # Prettier (write)
```

Run individual services in watch mode:

```bash
npm run dev --workspace @eletsos/api-server
npm run dev --workspace @eletsos/client-app
npm run dev --workspace @eletsos/integration-worker
```

AI Agent Service (Python):

```bash
cd packages/ai-agent-service
python -m venv .venv && source .venv/bin/activate
pip install -e '.[dev]'
ruff check .
pytest
uvicorn app.main:app --reload          # FastAPI on :8000
celery -A app.worker.celery_app worker  # background worker
```

## Repository layout

```
.
├── docker-compose.yml          # local stack: 4 services + postgres/neo4j/redis
├── infra/postgres/init/        # pgvector + pgcrypto extension bootstrap
├── packages/
│   ├── api-server/             # Node.js API (Express)
│   ├── client-app/             # React SPA (Vite)
│   ├── ai-agent-service/       # Python FastAPI + Celery
│   └── integration-worker/     # Node.js BullMQ worker
├── eslint.config.mjs           # shared ESLint (flat config)
├── .prettierrc.json            # shared Prettier config
├── tsconfig.base.json          # shared TypeScript options
└── .github/workflows/ci.yml    # lint + typecheck + test on push
```

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request:

- **Node job** — `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`
- **Python job** — `ruff check`, `pytest` in `packages/ai-agent-service`

## Conventions

- TypeScript everywhere on the Node/React side; strict mode on.
- Environment variables are read through a single typed loader per service
  (`src/config/env.ts` for Node, `app/config.py` for Python) — never `process.env`
  / `os.environ` scattered through the code.
- The API Server is the only service that writes to PostgreSQL and Neo4j; the AI
  Agent Service and Integration Worker hand results back through it.
