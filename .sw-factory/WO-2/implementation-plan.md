<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-2

**Work Order:** WO-2 — Provision Databases & Initialize Schemas
**Created At (UTC):** 2026-06-07

## Summary

WO-2 creates the persistence foundation defined by the Data Layer blueprint: the full PostgreSQL relational schema (users/roles/sessions, events/tasks/milestones/dependencies/risk_flags, deals, memory_items + pgvector embeddings, opportunities/signals, briefings/recommendations, duplicate_candidates, notification_log, oauth_tokens, integration_sync_state), an HNSW index on the embedding column, Neo4j constraints and indexes for the Ecosystem Graph (Person/Organization/Topic/Event node uniqueness, full-text name index, relationship index), Redis logical-DB conventions, idempotent migration tooling for both Postgres and Neo4j, and a seed script for the initial admin user, the three roles, and the default topic tags. All of this lives in a new `@eletsos/database` workspace package and is wired into Docker Compose as a one-shot `db-migrate` job so the stack self-initializes.

## Code Reuse And Package Structure

Reuse: the WO-1 monorepo conventions (npm workspaces, `tsconfig.base.json`, shared ESLint/Prettier, Vitest), and the existing `infra/postgres/init/00-extensions.sql` (extension enablement runs before migrations). The migration runners are intentionally dependency-light (only `pg` and `neo4j-driver`) so the schema, not a heavyweight tool, is the source of truth.

Created:
- `packages/database/package.json`, `tsconfig.json` — new `@eletsos/database` workspace
- `packages/database/src/config.ts` — typed env loader (DATABASE_URL, NEO4J_*, REDIS_URL, REDIS_CACHE_URL, admin seed vars)
- `packages/database/src/pg/runner.ts` — applies ordered `*.sql` files in a tracked, transactional, idempotent way
- `packages/database/src/pg/migrate.ts` — CLI entry (`migrate:pg`)
- `packages/database/src/neo4j/runner.ts` — applies ordered `*.cypher` files, tracked via `(:_Migration)` nodes
- `packages/database/src/neo4j/migrate.ts` — CLI entry (`migrate:neo4j`)
- `packages/database/src/migrate.ts` — runs Postgres then Neo4j migrations
- `packages/database/src/seed.ts` — seeds roles, admin user (bcrypt hash), and default topic tags
- `packages/database/src/redis.ts` — Redis logical-DB index conventions (queue vs cache/pub-sub)
- `packages/database/migrations/postgres/0001_init.sql` — full relational schema, types, indexes, HNSW index, updated_at trigger
- `packages/database/migrations/neo4j/0001_constraints.cypher` — graph constraints and indexes
- `packages/database/src/pg/runner.test.ts`, `packages/database/src/neo4j/runner.test.ts` — unit tests for the DB-free helpers (file discovery/ordering, statement splitting)
- `packages/database/README.md` — schema overview, Redis conventions, run instructions

Modified:
- root `package.json` — add `packages/database` to workspaces
- `docker-compose.yml` — add one-shot `db-migrate` service (runs migrations + seed after postgres/neo4j healthy); add a second Redis logical DB convention note

## Components And Flow

WO-2 has no blueprint runtime components; it realizes the Data Layer blueprint's storage contracts.

- **PostgreSQL schema** mirrors the blueprint's "Data stored" list. Enums model fixed lifecycles (`user_role`, `event_status`, `task_status`, `deal_stage`, `opportunity_status`, `memory_processing_status`, `duplicate_status`, `notification_status`, `risk_severity`, `recommendation_status`). UUID primary keys via `gen_random_uuid()` (pgcrypto). `memory_item_embeddings.embedding vector(1536)` with an HNSW index using `vector_cosine_ops` (matches the AI Agent Service `<=>` cosine retrieval contract). A `set_updated_at()` trigger keeps `updated_at` current.
- **Neo4j schema**: uniqueness constraints on `Person.id`, `Organization.id`, `Topic.id`, `EventNode.id`; a full-text index over Person/Organization `name` (directory search); a relationship property index (traversal). Idempotent (`IF NOT EXISTS`).
- **Migration runners**: `runPostgresMigrations({ databaseUrl, migrationsDir })` ensures a `schema_migrations` table, then applies each unapplied `*.sql` file inside its own transaction and records it. `runNeo4jMigrations(...)` tracks applied files as `(:_Migration {name})` and applies each statement. Pure helpers (`findMigrationFiles`, `splitCypherStatements`) are unit-tested without a database.
- **Seed**: idempotent upserts — `roles` (admin/manager/user), one admin `users` row (bcrypt password hash from `ADMIN_PASSWORD`), and `MERGE` of the five default `Topic` nodes (AI, Fintech, Cybersecurity, Healthcare, GCC).
- **Redis**: convention module documenting DB 0 = durable queues (AOF, set in WO-1 compose), DB 1 = cache/pub-sub.

Runner interface (Postgres):
```ts
export async function runPostgresMigrations(opts: {
  databaseUrl: string;
  migrationsDir: string;
}): Promise<{ applied: string[]; skipped: string[] }>;
export async function findMigrationFiles(dir: string, ext: string): Promise<string[]>;
```

## Steps

1. **Package skeleton** — create `@eletsos/database` with `package.json`, `tsconfig.json`, `config.ts`; register in root workspaces.
2. **Postgres migration** — author `migrations/postgres/0001_init.sql` (extensions guard, enums, all tables, FKs, indexes, HNSW index, updated_at trigger).
3. **Neo4j migration** — author `migrations/neo4j/0001_constraints.cypher` (constraints + indexes).
4. **Runners** — implement `pg/runner.ts`, `neo4j/runner.ts` with pure, testable helpers; CLI entries `pg/migrate.ts`, `neo4j/migrate.ts`, top-level `migrate.ts`.
5. **Seed + Redis** — implement `seed.ts` and `redis.ts`.
6. **Tests** — unit tests for file discovery/ordering and Cypher statement splitting.
7. **Compose** — add a one-shot `db-migrate` service; document Redis logical DBs.
8. **Docs** — `packages/database/README.md`.
9. **Verify** — `npm install`, root `lint`/`typecheck`/`test`/`build`.

## Testing

- **Automated (DB-free, runs in this environment):**
  - `packages/database/src/pg/runner.test.ts` — `findMigrationFiles` returns only `.sql`, numerically ordered; ignores non-migration files.
  - `packages/database/src/neo4j/runner.test.ts` — `splitCypherStatements` splits on statement boundaries, strips comments/blank statements.
  - Commands: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` at repo root.
- **Manual / integration (requires a database, documented for CI/local with Docker):**
  - `docker compose up -d postgres neo4j redis` then `npm run migrate --workspace @eletsos/database` and `npm run seed --workspace @eletsos/database`; verify tables via `psql \dt`, the HNSW index via `\di`, and Neo4j constraints via `SHOW CONSTRAINTS`.
  - Not executed here: no Docker daemon available. Covered as a checklist `[SKIP]` with reason; the `db-migrate` compose service and README document the path.
