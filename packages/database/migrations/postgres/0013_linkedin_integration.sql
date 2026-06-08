-- WO-32: LinkedIn integration rate-limit visibility and sync state.

CREATE TABLE IF NOT EXISTS linkedin_rate_limit_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint    text NOT NULL,
  event_type  text NOT NULL CHECK (event_type IN ('throttled', 'retry', 'success', 'error')),
  message     text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS linkedin_rate_limit_events_created_idx
  ON linkedin_rate_limit_events(created_at DESC);

INSERT INTO integration_sync_state (integration, healthy)
VALUES ('linkedin', true)
ON CONFLICT (integration) DO NOTHING;
