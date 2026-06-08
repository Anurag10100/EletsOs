-- WO-20: Deal sync metadata and conflict tracking for HubSpot bidirectional sync.

ALTER TABLE deals
  ADD COLUMN IF NOT EXISTS hubspot_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_synced_at timestamptz,
  ADD COLUMN IF NOT EXISTS local_dirty boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS deal_sync_conflicts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id         uuid NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  field_name      text NOT NULL,
  local_value     jsonb NOT NULL,
  remote_value    jsonb NOT NULL,
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolved_value  jsonb,
  resolved_source text CHECK (resolved_source IN ('local', 'remote', 'manual')),
  resolved_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS deal_sync_conflicts_deal_id_idx ON deal_sync_conflicts(deal_id);
CREATE INDEX IF NOT EXISTS deal_sync_conflicts_status_idx ON deal_sync_conflicts(status);
