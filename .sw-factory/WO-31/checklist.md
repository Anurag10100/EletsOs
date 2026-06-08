# WO-31 Checklist

- [x] Migration `0012_whatsapp_integration.sql`
- [x] Encrypted bearer token storage (`oauth_tokens` integration=`whatsapp`)
- [x] Webhook GET verification + POST HMAC (`/webhooks/whatsapp`)
- [x] Map inbound messages → `NormalizedMessageThread`
- [x] Scheduled sync: verify connectivity + republish 24h buffer
- [x] Documented API limitations in admin UI
- [x] API routes + client Integrations page section
- [x] Unit tests
