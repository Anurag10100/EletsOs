# WO-32 Review Log

## 2026-06-08
- LinkedIn connector follows OAuth patterns from HubSpot/Gmail with read-only scopes.
- Scheduled sync reads contact/org targets from Neo4j and publishes profiles + market signals via BullMQ.
- Rate limiter queues requests and logs throttle events to `linkedin_rate_limit_events` for admin visibility.
- Opportunity Engine picks up LinkedIn signals from PostgreSQL instead of development stubs.
