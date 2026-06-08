# WO-30 Checklist

- [x] Migration `0011_zoho_form_sync_configs.sql`
- [x] `NormalizedFormSubmission` message type + parser
- [x] Zoho OAuth + encrypted token storage (integration worker)
- [x] Scheduled polling with per-form interval + field mapping
- [x] Publish `NormalizedFormSubmission` + `NormalizedContactRecord`
- [x] Graph ingestion → Organizational Memory (`form` content type)
- [x] API routes: connect/disconnect/status/forms config
- [x] Admin UI on Integrations settings page
- [x] Unit tests
