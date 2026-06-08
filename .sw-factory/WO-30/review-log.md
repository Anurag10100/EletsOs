# WO-30 Review Log

## 2026-06-08
- Implemented Zoho Forms connector following HubSpot/Gmail patterns.
- Per-form sync config stored in `zoho_form_sync_configs` with JSON field mapping.
- Worker publishes both submission and contact records; API consumer stores submissions in memory and links entities.
- Admin UI supports OAuth connect, available-form picker, field mapping, and last-synced status per form.
