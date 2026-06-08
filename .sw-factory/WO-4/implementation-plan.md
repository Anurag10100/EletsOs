<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-4

**Work Order:** WO-4 — Scaffold Client App — Base React Application & Routing
**Created At (UTC):** 2026-06-08

## Summary

WO-4 replaces the WO-1 placeholder React shell with a routed single-page application: React Router, a shared `AppLayout` (header + navigation + outlet), home and not-found pages, a typed `VITE_*` env loader, and minimal global styles. Auth-gated routes, `ApiClient`, and WebSocket wiring are deferred to WO-7 and WO-8. Docker build accepts `VITE_*` build args so Compose-built bundles target the API Server.

## Code Reuse And Package Structure

Reuse the existing Vite + React + Vitest setup from WO-1 (`main.tsx`, `vite.config.ts`, nginx SPA fallback, `.env.example`).

Created/modified:

- `package.json` — add `react-router-dom`
- `src/config/env.ts` — typed loader for `VITE_API_BASE_URL`, `VITE_WS_URL`
- `src/routes/paths.ts` — route path constants for future feature WOs
- `src/routes/router.tsx` — `createBrowserRouter` with layout + pages
- `src/layouts/AppLayout.tsx` — shell with header, nav, `<Outlet />`
- `src/pages/HomePage.tsx`, `src/pages/NotFoundPage.tsx`
- `src/App.tsx` — `RouterProvider`
- `src/index.css` — minimal layout styles
- `src/main.tsx` — import global CSS
- `src/test/renderWithRouter.tsx` — test helper
- `src/App.test.tsx`, `src/routes/router.test.tsx` — routing tests
- `Dockerfile` — `VITE_*` build args

## Components And Flow

Browser loads `index.html` → `main.tsx` → `App` → `RouterProvider` → `AppLayout` wraps matched child route. Navigation uses `NavLink` for active styling. Unknown paths render `NotFoundPage` inside the layout.

## Steps

1. Add `react-router-dom` and write implementation plan (this file).
2. Add env loader, path constants, layout, pages, router.
3. Wire `App.tsx`, global CSS, Dockerfile build args.
4. Add routing tests; run lint/typecheck/test/build.

## Testing

- `router.test.tsx`: home route renders tagline; unknown path renders 404 copy.
- `App.test.tsx`: smoke test via `renderWithRouter`.
- Commands: `npm run lint/typecheck/test/build --workspace @eletsos/client-app`.
