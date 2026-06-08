# WO-16 Checklist

- [x] Migration `0003_opportunity_engine.sql`
- [x] `OpportunityRepository` + `SignalSourceRepository` + `EventDraftRepository`
- [x] REST: list, detail, act, dismiss, signal-sources
- [x] `OpportunityNotifier` — Redis subscribe + notification dedup
- [x] `POST /internal/opportunities` — ingestion hook for WO-17
- [x] Client feed + detail + signal sources admin UI
- [x] Notification bell navigates to opportunity detail
- [x] Tests + 8090 MCP sync
