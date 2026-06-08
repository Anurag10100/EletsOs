<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-7

**Work Order:** WO-7 — Implement Authentication & Authorization
**Created At (UTC):** 2026-06-08

## Summary

WO-7 delivers end-to-end auth: API Server login/refresh/logout/me with JWT access tokens, httpOnly refresh cookies backed by Redis, session audit rows in PostgreSQL, role-based middleware; Client App login page, AuthProvider, ApiClient with token refresh, and protected routes.

## API Server

- Env: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, TTLs, `CORS_ORIGINS`
- `src/auth/*` — user lookup, bcrypt verify, JWT sign/verify, Redis refresh store, session repository, auth service
- `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
- `requireAuth`, `requireRole` middleware; CORS + cookie-parser

## Client App

- `ApiClient` with Bearer header + credentials + 401 refresh retry
- `AuthProvider`, `LoginPage`, `ProtectedRoute`
- Home route gated; layout shows user + sign out

## Testing

- API: auth route unit tests with mocked pg/redis
- Client: protected route redirect, login page render

## Out of Scope

- OAuth/social login, password reset, MFA, WebSocket auth (WO-8)
