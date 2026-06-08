-- WO-18: Event draft per-section storage and brief fields.

ALTER TABLE event_drafts
  ADD COLUMN IF NOT EXISTS geographic_focus text,
  ADD COLUMN IF NOT EXISTS target_date date,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS market_analysis jsonb,
  ADD COLUMN IF NOT EXISTS programme_plan jsonb,
  ADD COLUMN IF NOT EXISTS stakeholder_map jsonb,
  ADD COLUMN IF NOT EXISTS commercial_plan jsonb,
  ADD COLUMN IF NOT EXISTS overview jsonb,
  ADD COLUMN IF NOT EXISTS generation_error text;

UPDATE event_drafts SET status = 'pending' WHERE status = 'draft';

DO $$ BEGIN
  ALTER TABLE event_drafts
    ADD CONSTRAINT event_drafts_status_check
    CHECK (status IN ('pending', 'ready', 'activated', 'discarded'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
