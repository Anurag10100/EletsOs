# Implementation Plan: WO-28

**Work Order:** WO-28 — HubSpot Integration

## Summary

HubSpot OAuth, scheduled contact/deal sync, webhook ingestion, bidirectional deal write-back, conflict detection (existing), and admin connect UI.

## Steps

1. HubSpot OAuth exchange + authorize redirect on integration worker
2. Scheduled sync (15 min) publishing NormalizedContact/Deal records
3. Webhook handlers with HMAC verification
4. Write-back consumer on `integration-sync-trigger` for local deal updates
5. API HubSpot status/connect/disconnect + admin UI

## Testing

- hubspot mappers, integration worker app/oauth/webhook tests
- API hubspot integration routes
