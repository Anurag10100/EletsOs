<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-13

**Work Order:** WO-13 — Organizational Memory — Content Library & Upload
**Created At (UTC):** 2026-06-08

## Summary

WO-13 delivers the Organizational Memory content library: PostgreSQL-backed memory item CRUD, upload pipeline with async processing dispatch, entity linking with proposed auto-links on integration ingestion, email/message thread ingestion from `integration:data`, and client library/detail/upload views.

## Database

- `0002_memory_items_extensions.sql` — `content_type`, `content_at`, `file_path`, full-text search index

## API Server

- `memory/memoryItemRepository.ts` — CRUD, list/search/filter, integration upsert dedupe
- `memory/memoryItemLinkRepository.ts` — entity link join table
- `memory/memoryEntityLinker.ts` — participant resolution + proposed links
- `memory/memoryProcessingService.ts` — BullMQ `memory:process` worker, upload validation, notifications
- `memory/memoryIngestionService.ts` — `NormalizedEmailThread` / `NormalizedMessageThread`
- `routes/api/v1/memory.ts` — REST endpoints + multer upload
- Extended `integrations/messages.ts` + `graphIngestionService.ts` for memory ingestion

## Client App

- `/library` list with filters, pagination, empty states
- `/library/:id` detail with proposed link confirm/dismiss
- `/library/upload` manual upload form
- Entity profile linked memory section

## Out of Scope

- AI embedding, transcription, summarization (next WO)
- Knowledge Query interface (separate WO)
