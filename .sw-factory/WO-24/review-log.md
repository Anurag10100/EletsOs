# WO-24 Review Log

## Verification

- Overdue incomplete tasks generate open risk flags and publish `RiskFlagCreated`
- Milestones behind schedule generate milestone-level flags
- Resolved tasks/milestones auto-clear matching open flags
- Escalation notifies event lead + task assignee with per-user dedup
- Users can acknowledge flags with optional notes via PATCH endpoint

## Deferred

- Status report generation (WO-25)
- Portfolio risk dashboard (Decision Intelligence Layer)
