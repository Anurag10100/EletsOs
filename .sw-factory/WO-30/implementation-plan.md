# WO-30 Implementation Plan

## Scope
Zoho Forms OAuth connector with scheduled polling, field mapping, normalized message delivery, and admin configuration UI.

## Steps
1. Add `zoho_form_sync_configs` migration and `NormalizedFormSubmission` message type.
2. Build integration-worker `zoho/` module: OAuth, API client, mappers, scheduled sync.
3. Extend graph ingestion to store form submissions in Organizational Memory (`contentType: form`).
4. Add API routes for Zoho connect/disconnect/status and per-form sync configuration.
5. Extend Integrations settings UI for Zoho connection, form picker, field mapping, and sync status.
6. Tests for mappers, message parsing, ingestion, and integration routes.

## Verification
- `npm run test -w @eletsos/api-server`
- `npm run test -w @eletsos/integration-worker`
- `npm run test -w @eletsos/client-app`
- Apply migration `0011_zoho_form_sync_configs.sql`
