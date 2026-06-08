-- WO-19: Link activated events to their source drafts.

DO $$ BEGIN
  ALTER TABLE events
    ADD CONSTRAINT events_source_draft_fk
    FOREIGN KEY (source_draft_id) REFERENCES event_drafts(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS events_source_draft_id_idx ON events(source_draft_id);
