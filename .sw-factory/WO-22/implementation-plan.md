# Implementation Plan: WO-22

**Work Order:** WO-22 — Revenue Intelligence Engine — Revenue Forecasting

## Summary

Extend forecast calculation with sponsor-score weighting, target gap analysis, risk alerts, Redis pub/sub events, REST forecast view, and client UI with live WebSocket refresh.

## Steps

1. Extend `forecastService` — sponsor likelihood multiplier, gap/risk logic, portfolio aggregate, pub/sub on recalc
2. `revenue/channels` + `forecastEventPublisher` — `ForecastUpdated`, `RevenueRiskAlert`
3. Wire deal create/update/ingestion to publish forecast events via `ForecastRecalcContext`
4. `GET /api/v1/revenue/forecast`
5. WebSocket fan-out on `eletsos:revenue:events`
6. Client `/revenue/forecast` — table view, risk banner, live refresh hook

## Testing

- forecastService unit tests, revenue route test, ForecastPage render test
