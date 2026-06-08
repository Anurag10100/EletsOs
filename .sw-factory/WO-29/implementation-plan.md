# Implementation Plan: WO-29

**Work Order:** WO-29 — Gmail Integration

## Summary

Google Workspace OAuth with offline refresh, scheduled Gmail thread ingestion to Organizational Memory, and admin connect UI.

## Steps

1. Gmail OAuth authorize/callback with encrypted token storage
2. Scheduled sync (30 min) publishing `NormalizedEmailThread` records
3. Token refresh + revoked-token handling via sync health alerts
4. Gmail API quota budgeting with backoff
5. API + admin UI connect/disconnect/status

## Testing

- gmail mappers, oauth redirect, API gmail routes
