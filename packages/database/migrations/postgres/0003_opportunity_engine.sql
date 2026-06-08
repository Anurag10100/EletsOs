-- WO-16: Opportunity Engine feed, notifications, and signal source configuration.

ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS recommended_action text,
  ADD COLUMN IF NOT EXISTS dismiss_reason text,
  ADD COLUMN IF NOT EXISTS resurfaced_at timestamptz,
  ADD COLUMN IF NOT EXISTS dismissed_signal_count integer;

CREATE TABLE IF NOT EXISTS event_drafts (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title                text NOT NULL,
  vertical             text,
  context              jsonb NOT NULL DEFAULT '{}',
  source_opportunity_id uuid REFERENCES opportunities(id) ON DELETE SET NULL,
  status               text NOT NULL DEFAULT 'draft',
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER event_drafts_set_updated_at BEFORE UPDATE ON event_drafts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DO $$ BEGIN
  ALTER TABLE opportunities
    ADD CONSTRAINT opportunities_source_event_draft_fk
    FOREIGN KEY (source_event_draft_id) REFERENCES event_drafts(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS signal_sources (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            text NOT NULL UNIQUE,
  display_name    text NOT NULL,
  enabled         boolean NOT NULL DEFAULT true,
  healthy         boolean NOT NULL DEFAULT true,
  last_error      text,
  last_fetched_at timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER signal_sources_set_updated_at BEFORE UPDATE ON signal_sources
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS opportunity_user_notifications (
  opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notified_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opportunity_id, user_id)
);

CREATE TABLE IF NOT EXISTS opportunity_user_actions (
  opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action         text NOT NULL CHECK (action IN ('dismissed', 'acted_on')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opportunity_id, user_id)
);

INSERT INTO signal_sources (slug, display_name, enabled, healthy)
VALUES
  ('news_api', 'News API', true, true),
  ('gov_feed', 'Government Announcements', true, true),
  ('linkedin', 'LinkedIn Activity', true, true)
ON CONFLICT (slug) DO NOTHING;
