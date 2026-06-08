# Implementation Plan: WO-26

**Work Order:** WO-26 — Portfolio Dashboard & Resource Allocation

## Summary

Leadership portfolio view with cached aggregation, event-driven cache invalidation, and resource allocation across active events.

## Steps

1. `portfolioService` + `resourceAllocationService` with Redis cache-aside (60s TTL)
2. `PortfolioEventConsumer` on risk/revenue/event-activated channels
3. REST `GET /portfolio/dashboard`, `/portfolio/resources`, `/portfolio/resources/:userId/tasks`
4. `PortfolioUpdated` WebSocket fan-out
5. Client Portfolio + Resource Allocation pages with live refresh

## Testing

- portfolioService unit test
- portfolio route auth + dashboard response
- PortfolioDashboardPage render test
