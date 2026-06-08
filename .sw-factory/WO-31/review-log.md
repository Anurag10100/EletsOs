# WO-31 Review Log

## 2026-06-08
- WhatsApp uses bearer token connect (not OAuth redirect) via worker `/whatsapp/connect`.
- Webhooks are the primary ingestion path; inbound messages are buffered for idempotency and 24h replay.
- Admin UI surfaces webhook URL, verify-token status, and explicit Cloud API limitations.
