<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-8

**Work Order:** WO-8 — Implement Real-time Notifications
**Created At (UTC):** 2026-06-08

## Summary

WO-8 completes Phase 1 plumbing: authenticated WebSocket at `/ws`, Redis pub/sub fan-out on cache DB, `notification_log` persistence, internal publish endpoint, REST list/mark-read APIs, and client notification bell with live updates.

## API Server

- `ws` WebSocket server on HTTP upgrade; JWT via `?token=` query param
- Redis channel `notifications:user:{userId}` + subscriber fan-out to local connections
- `POST /internal/notifications` — publish (internal CIDR gate)
- `GET /api/v1/notifications`, `POST /api/v1/notifications/:id/read`
- Graceful shutdown closes WS + Redis subscriber

## Client App

- `NotificationProvider` — WebSocket connect when authenticated, reconnect backoff
- `NotificationBell` in `AppLayout` — unread count + recent list
- Uses `VITE_WS_URL` (default `ws://localhost:4000/ws`)

## Out of Scope

- Push notifications, email digests, domain-specific notification types (feature WOs)

## Testing

- API: notification service, internal publish route, REST routes (mocked deps)
- Client: NotificationBell render with mocked context
