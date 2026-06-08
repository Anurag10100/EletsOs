# Implementation Plan: WO-23

**Work Order:** WO-23 — Autonomous Project Manager — Event Workspace & Task Management

## Summary

Deliver full Event Workspace task management: CRUD, dependencies, assignment notifications, plan-based generation, risk flag display, and real-time WebSocket updates.

## Steps

1. Migration `0007_apm_task_source.sql` — `generated_by_system` on tasks
2. Expand `taskRepository`, `taskService`, `workspaceService`, dependency validation
3. REST workspace + task endpoints under `/api/v1/events/:id/*`
4. Publish `TasksGenerated` / `TaskUpdated` / `TaskAssigned` on Redis; WebSocket fan-out
5. Client Event Workspace UI with milestones, empty state, overdue styling, live refresh

## Testing

- dependencyValidation, workspace route, EventWorkspacePage render
