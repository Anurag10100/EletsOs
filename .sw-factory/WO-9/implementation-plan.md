<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-9

**Work Order:** WO-9 — Implement Ecosystem Graph — Person & Organization Directory
**Created At (UTC):** 2026-06-08

## Summary

WO-9 starts Phase 2 by implementing the core Ecosystem Graph write/read path in the API Server (Neo4j) and a Directory UI in the client: Person and Organization CRUD, full-text directory search, WORKS_AT linking, and authenticated REST under `/api/v1/graph/*`. Relationships beyond employment, graph visualization, duplicate merge, and HubSpot sync are deferred to WO-10–12 / WO-28.

## API Server

- `src/graph/*` — Neo4j repositories + service layer
- Routes: people, organizations, search, works-at link
- All routes require auth; writes allowed for authenticated roles (WO-7)

## Client App

- `/directory` page with search + create forms + results list
- Nav link in `AppLayout`

## Testing

- API route tests with mocked Neo4j session
- Client directory page render test
