-- Risk flag lifecycle: milestone linkage, acknowledgments, escalation dedup.
ALTER TABLE risk_flags
  ADD COLUMN IF NOT EXISTS milestone_id uuid REFERENCES milestones(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS acknowledged_at timestamptz,
  ADD COLUMN IF NOT EXISTS acknowledged_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS acknowledgment_note text;

CREATE INDEX IF NOT EXISTS risk_flags_milestone_id_idx ON risk_flags(milestone_id);
CREATE INDEX IF NOT EXISTS risk_flags_acknowledged_at_idx ON risk_flags(acknowledged_at);

CREATE TABLE IF NOT EXISTS risk_flag_notifications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  risk_flag_id      uuid NOT NULL REFERENCES risk_flags(id) ON DELETE CASCADE,
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notified_at       timestamptz NOT NULL DEFAULT now(),
  last_renotified_at timestamptz,
  CONSTRAINT risk_flag_notifications_unique UNIQUE (risk_flag_id, user_id)
);

CREATE INDEX IF NOT EXISTS risk_flag_notifications_flag_id_idx ON risk_flag_notifications(risk_flag_id);
