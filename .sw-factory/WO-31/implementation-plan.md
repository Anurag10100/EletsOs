# WO-31 Implementation Plan

## Scope
WhatsApp Business Cloud API connector with encrypted bearer token storage, webhook ingestion, scheduled buffer replay within 24h, and explicit limitation surfacing in admin UI.

## Steps
1. Migration for `whatsapp_connection_config` and `whatsapp_inbound_messages` buffer.
2. Integration worker: mappers, webhook handler (GET verify + POST HMAC), connect/disconnect, scheduled sync.
3. API routes for connect/disconnect/status with webhook registration info.
4. Admin UI with credential form, webhook URL, and limitations notice.
5. Tests for mappers, webhooks, and API routes.

## Verification
- `npm run test -w @eletsos/api-server`
- `npm run test -w @eletsos/integration-worker` (Zoho/WhatsApp targeted tests)
- `npm run test -w @eletsos/client-app`
- Apply migration `0012_whatsapp_integration.sql`
