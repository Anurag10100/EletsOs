# Implementation Plan: WO-24

**Work Order:** WO-24 — Autonomous Project Manager — Risk Detection & Escalation

## Summary

Deliver hourly risk detection for overdue tasks, at-risk milestones, and dependency delays; escalation notifications with dedup; acknowledgment API; workspace UI updates.

## Steps

1. Migration `0008_risk_flag_acknowledgments.sql`
2. `riskDetectionService` + hourly `riskScheduler`
3. `escalationNotifier` on `eletsos:apm:risk` pub/sub
4. `PATCH /events/:id/risk-flags/:flagId/acknowledge`
5. Event Workspace acknowledge UI + live refresh via risk events
6. Recheck risks after task status updates

## Testing

- riskDetectionService, escalationNotifier, acknowledge route tests
