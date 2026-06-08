-- WO-27: Executive briefings and strategic recommendations metadata

ALTER TABLE briefings
  ADD COLUMN IF NOT EXISTS job_id text,
  ADD COLUMN IF NOT EXISTS action_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS requested_by uuid REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE recommendations
  ADD COLUMN IF NOT EXISTS pattern_key text,
  ADD COLUMN IF NOT EXISTS dismissed_at timestamptz,
  ADD COLUMN IF NOT EXISTS dismissed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS acted_on_at timestamptz,
  ADD COLUMN IF NOT EXISTS acted_on_by uuid REFERENCES users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS recommendations_active_pattern_key_idx
  ON recommendations(pattern_key)
  WHERE status = 'active' AND pattern_key IS NOT NULL;
