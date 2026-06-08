# Implementation Plan: WO-19

**Work Order:** WO-19 — Event Creation Engine — Draft Activation

## Summary

Wire draft activation: validate required fields, create live `events` record, seed APM tasks via `TaskGeneratorService.generateFromPlan`, link opportunity status, and deliver client activation UX with workspace handoff.

## Steps

1. `EventActivationService` + `activationValidation` + `eventRepository`
2. `apm/taskGeneratorService` entry point (milestone + task batch from plan sections)
3. API routes: `POST /drafts/:id/activate`, `PATCH /drafts/:id`, `GET /:id/workspace`, discard confirmation header
4. Client: activation requirements, Activate/Discard, `EventWorkspacePage` summary shell
5. Migration `0005_event_activation.sql` — `events.source_draft_id` FK

## Testing

- activationValidation, taskGeneratorService, eventActivationService unit tests
- EventWorkspacePage render test
