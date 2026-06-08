# @eletsos/database

Database provisioning, migrations, and seed data for EletsOS. Owns the schema for
all three datastores defined in the Data Layer blueprint.

## Datastores

- **PostgreSQL (+ pgvector)** — operational data and semantic-search embeddings.
- **Neo4j** — the Ecosystem Graph (constraints + indexes only; nodes are written by features).
- **Redis** — logical-DB conventions (see below); AOF persistence is configured in `docker-compose.yml`.

## Migration tooling

Lightweight, dependency-light runners apply ordered migration files and record
what has been applied so re-running is safe (idempotent):

- PostgreSQL: ordered `migrations/postgres/*.sql`, tracked in a `schema_migrations` table; each file runs in its own transaction.
- Neo4j: ordered `migrations/neo4j/*.cypher`, tracked as `(:_Migration {name})` nodes.

### Commands

```bash
# From repo root (uses DATABASE_URL / NEO4J_URI / NEO4J_* env vars; sensible localhost defaults)
npm run migrate --workspace @eletsos/database          # postgres then neo4j
npm run migrate:pg --workspace @eletsos/database
npm run migrate:neo4j --workspace @eletsos/database
npm run seed --workspace @eletsos/database             # roles + admin user + default topics
```

With the local stack, the one-shot `db-migrate` Compose service runs migrations
and seed automatically once `postgres` and `neo4j` are healthy:

```bash
docker compose up db-migrate
```

## PostgreSQL schema (0001_init.sql)

Identity: `roles`, `users`, `sessions`.
Events & execution: `events`, `milestones`, `tasks`, `task_dependencies`, `risk_flags`.
Revenue: `deals`, `revenue_forecasts`.
Memory: `memory_items`, `memory_item_embeddings` (pgvector, HNSW cosine index), `memory_item_links`.
Opportunity: `signals`, `opportunities`, `opportunity_signals`.
Decision: `briefings`, `recommendations`.
Graph support: `duplicate_candidates`, `merge_history`.
Notifications: `notification_log`.
Integrations: `oauth_tokens` (encrypted), `integration_sync_state`.

The embedding column is `vector(1536)` with an HNSW index using `vector_cosine_ops`,
matching the AI Agent Service's `<=>` cosine-distance retrieval contract.

## Neo4j schema (0001_constraints.cypher)

Uniqueness constraints on `Person.id`, `Organization.id`, `Topic.id`, `Topic.name`,
`EventNode.id`; a full-text index over Person/Organization `name`; property indexes
for traversal; and a relationship-property index on `RELATED_TO.kind`.

## Redis logical databases

| DB  | Purpose                         | Durability         |
| --- | ------------------------------- | ------------------ |
| 0   | Job queues (BullMQ, Celery)     | AOF persistence on |
| 1   | Cache + WebSocket pub/sub       | ephemeral          |

Provide `REDIS_URL` (queue, `.../0`) and `REDIS_CACHE_URL` (cache, `.../1`).

## Environment variables

`DATABASE_URL`, `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`, `REDIS_URL`,
`REDIS_CACHE_URL`, and for seeding: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_DISPLAY_NAME`.
