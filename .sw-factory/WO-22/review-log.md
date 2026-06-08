# WO-22 Review Log

## Verification

- `recalculateEventForecast` applies stage weights × sponsor likelihood, persists snapshot, publishes `ForecastUpdated` and `RevenueRiskAlert` when below threshold
- `GET /api/v1/revenue/forecast` returns per-event and portfolio aggregates with gap and risk flags
- Deal routes/ingestion pass neo4j + redis context for synchronous recalc
- WebSocket broadcasts revenue channel events; Forecast page refreshes without full reload

## Notes

- Portfolio dashboard consumption of risk alerts deferred to Decision Intelligence Layer WO
- Risk threshold configurable via `ForecastRecalcContext.riskThresholdRatio` (default 0.7)
