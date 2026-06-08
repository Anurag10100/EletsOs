# Implementation Plan: WO-25

**Work Order:** WO-25 — Autonomous Project Manager — Status Report Generation

## Summary

On-demand AI status reports: fetch workspace context, generate prose via LLM, persist reports, notify user, and surface in Event Workspace with download.

## Steps

1. Migration `0009_event_status_reports.sql`
2. `statusReportContextService` + internal context endpoint
3. Dispatch `GenerateStatusReport` + `StatusReportResult` agent callback
4. AI `StatusReportGenerator` Celery task
5. REST POST/GET status-report routes
6. Event Workspace UI: generate, view, download, live refresh

## Testing

- statusReportAgentResultService, status report routes, status report generator test
