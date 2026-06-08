<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-11

**Work Order:** WO-11 — Ecosystem Graph — Duplicate Detection & Merge
**Created At (UTC):** 2026-06-08

## Summary

WO-11 implements duplicate detection, a PostgreSQL-backed review queue, and a Neo4j merge workflow for Person and Organization records. Detection runs after manual record creation; managers/admins review pairs, resolve field conflicts, merge or dismiss.

## API Server

- `duplicateRepository.ts` — `duplicate_candidates` + `merge_history` PG access
- `duplicateDetectionService.ts` — fuzzy name/email matching, queue pairs
- `mergeService.ts` — field resolution, relationship/tag migration, node deletion, audit log
- Routes under `/api/v1/graph/duplicates` (manager/admin only):
  - `GET /` — pending queue
  - `GET /:id` — side-by-side comparison
  - `POST /:id/merge` — execute merge
  - `POST /:id/dismiss` — dismiss pair
- Hook `scanAndQueueDuplicatesForNode` on person/org create

## Client App

- `/duplicates` queue + `/duplicates/:id` review/merge UI
- Nav link visible to manager/admin only

## Testing

- API duplicates route tests (list, dismiss, role guard)
- Client DuplicatesPage render test

## Out of Scope

- Integration ingestion batch detection (WO-12)
- Auto-merge without human review
