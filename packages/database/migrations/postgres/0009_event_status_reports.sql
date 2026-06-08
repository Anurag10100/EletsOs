-- On-demand AI-generated event status reports.
CREATE TABLE IF NOT EXISTS event_status_reports (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  job_id        text NOT NULL,
  requested_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  content       text NOT NULL,
  summary       jsonb NOT NULL DEFAULT '{}'::jsonb,
  generated_at  timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS event_status_reports_event_id_idx ON event_status_reports(event_id);
CREATE INDEX IF NOT EXISTS event_status_reports_job_id_idx ON event_status_reports(job_id);
CREATE INDEX IF NOT EXISTS event_status_reports_generated_at_idx ON event_status_reports(generated_at DESC);
