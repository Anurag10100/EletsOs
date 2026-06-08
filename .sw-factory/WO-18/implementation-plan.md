# Implementation Plan: WO-18

**Work Order:** WO-18 — Event Creation Engine — Draft Generation & Editor

## Summary

Deliver Event Brief submission, async AI draft generation across five sections, draft editing with source attribution, and opportunity act-on handoff — without activation (WO-19).

## Steps

1. Migration `0004_event_draft_sections.sql` — per-section JSONB, brief fields, status lifecycle
2. API `events/` module — repository, dispatch, agent-results handlers, REST routes
3. AI Agent `events/` — `EventDraftGenerator`, `DraftSectionRegenerator`, Celery task wiring
4. Client — brief form, draft list, section editor, notification navigation
5. Update opportunity act-on → dispatch generation + navigate to draft editor

## Testing

- `packages/api-server`: events routes + agent result service
- `packages/ai-agent-service`: draft generator test
- `packages/client-app`: EventDraftListPage render test
