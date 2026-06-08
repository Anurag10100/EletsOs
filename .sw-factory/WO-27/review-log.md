# WO-27 Review Log

## Verification

- Daily beat + POST `/briefings/generate` dispatch AI briefing jobs
- BriefingResult persists content, action items, notifies leadership, publishes BriefingReady
- RecommendationResult dedupes active patterns, supports dismiss and act-on → event draft
- Client briefings feed (reverse chrono), portfolio recommendations with supporting data

## Notes

- Requires AI agent service + Celery beat for scheduled generation
- Run migration `0010_briefings_recommendations_metadata.sql` locally
