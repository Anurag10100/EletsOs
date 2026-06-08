# WO-17 Checklist

- [x] `SignalScanner` + dev stub fetchers for news_api / gov_feed
- [x] `OpportunityGeneratorService` with dedup + LLM/stub assessment
- [x] `ScanProcessor` orchestration + agent-results callbacks
- [x] Celery beat `agent.scan_market_signals` + `ScanMarketSignals` job
- [x] `/internal/agent-results` handlers for SignalBatch + OpportunityCreated
- [x] `signalRepository` upsert + source health updates
- [x] `ai-agent-beat` docker-compose service
- [x] Tests + 8090 MCP sync
