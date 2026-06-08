<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-12

**Work Order:** WO-12 — Ecosystem Graph — Integration Ingestion Consumer
**Created At (UTC):** 2026-06-08

## Summary

WO-12 implements the API Server `GraphIngestionConsumer` that consumes normalized integration payloads from the Redis `integration:data` queue, upserts Person/Organization nodes in Neo4j with field-level override protection, triggers duplicate detection after batches, publishes graph ingestion events to Redis pub/sub, and exposes admin sync status for AC-EG-009.5.

## API Server

- `integrations/messages.ts` — typed queue payloads + parser
- `integrations/graphIngestionConsumer.ts` — BullMQ worker on `integration:data`
- `integrations/graphIngestionService.ts` — message routing, batch duplicate scans, sync state updates
- `graph/ingestionRepository.ts` — upsert + relationship resolution with override protection
- `graph/manualOverrides.ts` — override helpers; wired into manual PATCH updates
- `integrations/integrationSyncStateRepository.ts` — PG `integration_sync_state` access
- `integrations/ingestionEventPublisher.ts` — Redis pub/sub for created/updated records
- `GET /api/v1/integrations/sync-status` — admin-only sync health view
- Startup/shutdown wiring in `src/index.ts`

## Client App

- `/settings/integrations` admin page listing last sync timestamps and health per integration

## Testing

- Message parser unit tests
- Ingestion service batch + immediate duplicate scan tests
- Integrations route auth tests
- Manual override helper tests
- Integrations settings page render test

## Out of Scope

- HubSpot/Gmail/Zoho connectors (WO-28+)
- Manual entity creation flows (WO-9)
