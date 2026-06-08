<!--lint disable no-undefined-references strong-marker-->

# Work Order Execution Checklist: WO-8

**Work Order Number:** WO-8
**Work Order Title:** Implement Real-time Notifications
**Initialized At (UTC):** 2026-06-08

## Phase 1: Start / Context Gathering

- [x] Review WO-8 scope (MCP unavailable; API Server + Client App blueprints applied)
- [x] WO-2 `notification_log` schema + Redis cache DB pub/sub conventions reused
- [x] context.md updated

- [x] **Certification: Phase 1 complete. Proceeding to Phase 2.**

## Phase 2: Planning And Implementation

- [x] implementation-plan.md written
- [x] WebSocket `/ws` with JWT auth; Redis fan-out; internal publish; REST list/mark-read
- [x] Client NotificationProvider + NotificationBell in header
- [x] 16 API tests + 6 client tests

- [x] **Certification: Phase 2 complete. Proceeding to Phase 3.**

## Phase 3: Review And Verification

- [x] review-log.md verdict APPROVED
- [x] Out of scope avoided (push/email digests, domain notification types)

- [x] **Certification: Phase 3 complete.**

## Final Completion Check

- [x] Checklist complete
- [SKIP] MCP status update to in_review — MCP unavailable

## Verification

- api-server: lint / typecheck / test (16) / build — pass
- client-app: lint / typecheck / test (6) / build — pass

## Manual smoke (local stack)

```bash
# Publish a test notification (replace USER_ID from seed admin)
curl -X POST http://localhost:4000/internal/notifications \
  -H 'Content-Type: application/json' \
  -H 'X-Forwarded-For: 10.0.0.5' \
  -d '{"userId":"<admin-uuid>","type":"system.ping","payload":{"message":"Hello from WO-8"}}'
```

Sign in at the client — bell should show live update when WebSocket connected.
