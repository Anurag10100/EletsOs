<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-6

**Work Order:** WO-6 — Scaffold Integration Worker — Base Worker, BullMQ & OAuth Storage
**Created At (UTC):** 2026-06-08

## Summary

WO-6 turns the WO-1 Integration Worker placeholder into a long-running service: an Express webhook/OAuth HTTP server, BullMQ worker consuming `integration:sync-trigger` jobs, a publisher stub for `integration:data`, and AES-256-GCM encrypted OAuth token persistence in PostgreSQL (`oauth_tokens`). Per-integration OAuth flows and external API clients are deferred to WO-28+.

## Code Reuse And Package Structure

Reuse `src/config/env.ts`, Vitest setup, and WO-2 `oauth_tokens` schema. Align queue names with the Integration Worker blueprint and API Server contracts.

Created/modified:

- `package.json` — `bullmq`, `ioredis`, `pg`, `express`
- `src/infra/postgres.ts`, `src/infra/queues.ts`
- `src/crypto/tokenEncryption.ts` — AES-256-GCM encrypt/decrypt
- `src/oauth/tokenRepository.ts` — upsert/get/delete encrypted tokens
- `src/workers/syncTriggerWorker.ts` — BullMQ consumer (stub processor)
- `src/server/app.ts`, `src/server/routes/*` — health, OAuth callback skeleton, webhook stub + HMAC helper
- `src/index.ts` — bootstrap HTTP + worker, graceful shutdown
- Tests for encryption, HMAC, HTTP health, repository (mocked pg optional)
- `docker-compose.yml` — expose webhook port 4100

## Steps

1. Dependencies + env (unchanged keys sufficient).
2. Crypto + OAuth token repository.
3. BullMQ queues/worker.
4. Express webhook server.
5. Wire `index.ts`, update compose, tests, verify.

## Testing

- Unit: encryption roundtrip, HMAC verification, env loader (existing), HTTP `/health` via supertest with mocked deps.
- Commands: lint/typecheck/test/build for `@eletsos/integration-worker`.
