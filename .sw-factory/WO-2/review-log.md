<!--lint disable strong-marker-->

# Review Log: WO-2

**Work Order:** WO-2 — Provision Databases & Initialize Schemas
**Initialized At (UTC):** 2026-06-07

This file records review and verification rounds. Append new rounds; do not overwrite prior rounds.

---

## Round 1

Reviewed by a dedicated read-only review delegate against the WO scope and the Data Layer blueprint.

### Requirements Alignment

**Blocking:** None.

**Advisory:** Extra support tables beyond the WO bullet list (`revenue_forecasts`, `memory_item_links`, `opportunity_signals`, `merge_history`) — intentional foundational schema for downstream features; documented.

### Blueprint Alignment

**Blocking:** None. `vector(1536)` + HNSW `vector_cosine_ops`, encrypted token columns, and the graph-vs-relational split all match the blueprint.

### Architecture And Conventions

**Advisory:** Redis URL `/0` inconsistency across Compose services (fixed in Round 2 cleanup).

### Tests And Build

**Commands run:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` — all pass. Migrations not applied to a live DB (no Docker daemon).

**Blocking (B1):** The CLI main-module guard `import.meta.url === \`file://${process.argv[1]}\`` does not match relative `argv[1]` paths, so `npm run migrate`/`seed` and the Docker `db-migrate` service could silently exit 0 without running migrations.

**Advisory:** Triggers not idempotent on manual re-run (safe under the tracked runner); Neo4j migrations not transactional; Cypher splitter naive for semicolons in string literals; helper-only test coverage.

### Security, Privacy, And Data Safety

**Blocking:** None. No secrets committed; admin password is a documented dev default; OAuth columns are ciphertext.

### Round 1 Verdict

- Total blocking: 1 (B1)
- **Verdict:** CHANGES_REQUESTED

---

## Round 2

Re-review after fixing B1.

### Fix applied

- Added `src/util/cli.ts` `isMainModule(importMetaUrl)` that resolves `process.argv[1]` to an absolute file URL via `pathToFileURL(path.resolve(argv1))` before comparing, and returns false when argv[1] is missing.
- Replaced the broken guard in all four CLI entry files (`migrate.ts`, `seed.ts`, `pg/migrate.ts`, `neo4j/migrate.ts`).
- Added `src/util/cli.test.ts` (relative-invocation match, non-match, missing argv).
- Tidied Redis URL `/0` consistency in `docker-compose.yml` (advisory from Round 1).

### Tests And Build

**Commands run:**

- `npm run lint` / `typecheck` — clean
- `npm test` — 10 tests pass (api-server 1, client-app 1, database 6, integration-worker 2)
- `npm run build` — clean
- `npm run migrate --workspace @eletsos/database` — now **executes** and reaches a live PostgreSQL on localhost:5432, failing with a Postgres role/auth error (`InitializeSessionUserId`) rather than a silent exit 0. This confirms the guard fires and migration code runs. (Full DDL apply against a pgvector-enabled PostgreSQL is the Docker/CI path; not run here because no Docker daemon is available and the host PG lacks the `eletsos` role/pgvector.)

**Blocking:** None.

### Round 2 Verdict

- Total blocking: 0
- Files reviewed: `@eletsos/database` package, migrations, Compose, root workspace
- **Verdict:** APPROVED
