<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-10

**Work Order:** WO-10 — Implement Graph Relationships, Topics & Events
**Created At (UTC):** 2026-06-08

## Summary

WO-10 extends the Ecosystem Graph beyond Person/Organization directory (WO-9) with Topic and EventNode nodes, generic `RELATED_TO` relationships keyed by `kind`, and entity profile views showing a node's neighborhood. Graph visualization and duplicate merge remain deferred to WO-11–12.

## API Server

- `src/graph/topicRepository.ts` — list/get seeded Topic nodes
- `src/graph/eventRepository.ts` — EventNode CRUD
- `src/graph/relationshipRepository.ts` — create/delete/list `RELATED_TO` edges
- `src/graph/nodeRepository.ts` — generic node lookup + neighborhood
- Routes under `/api/v1/graph/*`:
  - `GET /topics`, `GET /topics/:id`
  - `GET|POST /events`, `GET|PATCH /events/:id`
  - `GET /nodes/:id` — node detail + relationships + works-at (person)
  - `POST /relationships`, `DELETE /relationships`
- Auth required on all routes

## Client App

- `/directory/:entityType/:id` entity profile page
- Search results link to profiles
- Forms to link topics (interested_in) and create events + relationships

## Testing

- API route tests (topics list, create event, create relationship, auth required)
- Client entity profile render test

## Out of Scope (WO-11–12 / WO-28)

- Interactive graph visualization
- Duplicate detection/merge workflow
- HubSpot sync
