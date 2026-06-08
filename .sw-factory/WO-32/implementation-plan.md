# WO-32 Implementation Plan

## Scope
LinkedIn OAuth connector with read-only profile and activity signal ingestion, rate limiting, and Opportunity Engine feed.

## Steps
1. Add `NormalizedLinkedInProfile` and `NormalizedMarketSignal` message types + migration for rate-limit events.
2. Integration worker: OAuth, API client, rate limiter, Neo4j contact/org targets, scheduled sync.
3. API ingestion: profile → Ecosystem Graph; signals → `signals` table + source health.
4. AI agent: LinkedIn `fetch_signals_for_source` reads persisted signals from PostgreSQL.
5. Admin UI: connect/disconnect, sync status, rate limit health indicator.
6. Tests and WO-32 artifacts.
