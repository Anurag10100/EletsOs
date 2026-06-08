# WO-26 Review Log

## Verification

- GET `/portfolio/dashboard` returns active events with completion %, pipeline vs target, risk counts
- GET `/portfolio/resources` returns per-user load with over-commitment flag
- Risk/revenue/event-activated events invalidate cache and publish `PortfolioUpdated`
- Client shows last-refresh timestamp, risk badges, empty states, and member task drill-down

## Notes

- Portfolio routes restricted to admin/manager roles
- Default over-commitment threshold: 12 open tasks
