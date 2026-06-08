# Implementation Plan: WO-21

**Work Order:** WO-21 — Revenue Intelligence Engine — Sponsor Scoring & Account Intelligence

## Summary

Deliver nightly sponsor scoring via the AI agent, persist scores on Neo4j organization records, expose consolidated account intelligence via API, and surface sponsor score + history in the client directory and account view.

## Steps

1. API `revenue/` module — sponsor score types, Neo4j persistence, warm intro traversal, scoring targets, account intelligence assembly, agent-result handler
2. REST `GET /api/v1/accounts/:orgId/intelligence` + internal `GET /internal/revenue/sponsor-scoring-targets`
3. Graph directory — organization sort/filter by `sponsorScoreLikelihood`
4. AI `SponsorScoringProcessor` + Celery beat `agent.score_sponsors`
5. Client `/accounts/:orgId` intelligence page + directory org score controls

## Testing

- sponsorScoreAgentResultService, accounts routes, score_sponsors task, AccountIntelligencePage render
