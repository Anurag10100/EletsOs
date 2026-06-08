# WO-25 Review Log

## Verification

- POST `/events/:id/status-report` dispatches `GenerateStatusReport` and returns jobId
- Agent fetches context, generates markdown report, callbacks `StatusReportResult`
- Reports stored with summary stats and clear `generatedAt` timestamp
- Workspace UI shows report, supports download, polls until job completes

## Notes

- Requires AI agent service running for live generation
- Run migration `0009_event_status_reports.sql` locally
