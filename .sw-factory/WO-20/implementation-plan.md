# Implementation Plan: WO-20

**Work Order:** WO-20 — Revenue Intelligence Engine — Deal Management & Pipeline

## Summary

Deliver deal CRUD, pipeline view with stale detection, HubSpot sync consumer for `NormalizedDealRecord`, write-back via `integration:sync-trigger`, conflict surfacing, and client pipeline UI.

## Steps

1. Migration `0006_deal_sync.sql` — sync metadata + `deal_sync_conflicts`
2. `deals/` module — repository, ingestion, sync publisher, service
3. `revenue/forecastService` — recalc on deal changes (won/lost/stage)
4. Extend `integration:data` consumer for `NormalizedDealRecord`
5. REST `/api/v1/deals/*` + `GET /api/v1/events` list
6. Client `/revenue/pipeline` — filters, detail panel, conflict resolution, create deal

## Testing

- dealIngestionService, deals routes, PipelinePage render
