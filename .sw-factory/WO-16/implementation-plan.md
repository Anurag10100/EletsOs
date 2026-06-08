# Implementation Plan: WO-16

**Work Order:** WO-16 — Opportunity Engine — Feed, Notifications & Actions
**Created At (UTC):** 2026-06-08T12:00:00Z

## Summary

Deliver the user-facing Opportunity Engine: PostgreSQL-backed feed with filters, in-app notifications on new opportunities, act-on (event draft stub) and dismiss flows, admin signal source configuration, and Redis pub/sub notifier for `OpportunityCreated` events.

## Code Reuse And Package Structure

**Reuse**
- `notificationService.ts` + WebSocket fan-out for `opportunity_created` notifications
- `duplicateRepository.ts` / `memoryItemRepository.ts` — list + lifecycle patterns
- `IntegrationsSettingsPage.tsx` — admin settings table pattern
- `ContentLibraryPage.tsx` — feed list + filters

**Created / modified**
- Migration `0003_opportunity_engine.sql` — signal_sources, event_drafts stub, dismiss/resurface columns
- API: `opportunities/*` module, `POST /internal/opportunities`, `OpportunityNotifier`
- Client: feed, detail, signal sources pages; notification deep-link

## Components And Flow

1. WO-17 (future) or `POST /internal/opportunities` creates opportunity → publishes `eletsos:opportunity:events`
2. `OpportunityNotifier` subscribes → `publishNotification` per eligible active user (deduped)
3. Client feed lists/filters opportunities; detail shows signals + act/dismiss
4. Act-on creates `event_drafts` row and marks opportunity `in_progress`
5. Dismiss archives with optional reason; resurfacing when new signals exceed dismissed count

## Testing

- `packages/api-server`: opportunities routes + internal create endpoint
- `packages/client-app`: OpportunityFeedPage render test
