# Implementation Plan: WO-17

**Work Order:** WO-17 — Opportunity Engine — Signal Scanning & AI Generation

## Summary

Implement periodic signal scanning and LLM-backed opportunity generation in the AI Agent Service, with API Server persistence via extended `/internal/agent-results` handlers for `SignalBatchResult` and `OpportunityCreatedResult`.

## Steps

1. AI Agent `opportunity/` package — scanner, fetchers (dev stubs), graph context, generator, scan processor
2. Celery `agent.scan_market_signals` beat task + `ScanMarketSignals` job type
3. API `signalRepository` + `opportunityAgentResultService` + extended agent-results router
4. Docker `ai-agent-beat` service
5. Tests + artifacts

## Testing

- `cd packages/ai-agent-service && pytest`
- `cd packages/api-server && npm test`
