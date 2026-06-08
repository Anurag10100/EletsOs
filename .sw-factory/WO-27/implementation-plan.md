# Implementation Plan: WO-27

**Work Order:** WO-27 — Executive Briefings & Strategic Recommendations

## Summary

Proactive AI executive briefings (daily + on-demand) and weekly strategic recommendations with dismiss/act-on flows.

## Steps

1. Migration `0010_briefings_recommendations_metadata.sql`
2. Briefing/recommendation repositories, context services, agent result handlers
3. Internal portfolio context endpoints + REST briefings/recommendations routes
4. AI `BriefingGenerator` + `StrategicRecommendationGenerator` with Celery beat
5. Client briefings feed, portfolio recommendations panel, notifications

## Testing

- briefingAgentResultService, briefings routes, briefing generator test, briefings page test
