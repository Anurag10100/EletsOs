# WO-20 Review Log

| Step | Status | Notes |
|------|--------|-------|
| Schema + repository | pass | idempotency key + conflict table |
| HubSpot ingest | pass | NormalizedDealRecord on integration:data |
| Sync write-back | pass | integration:sync-trigger queue publish |
| Pipeline API + UI | pass | stage board, filters, detail panel |
| Forecast hook | pass | recalc on create/update/won/lost |
| Tests | pass | api-server + client-app |

**Deferred:** Sponsor scoring, full forecasting UI, HubSpot connector (separate WOs)
