-- WO-30: Zoho Forms per-form sync configuration and field mappings.

CREATE TABLE IF NOT EXISTS zoho_form_sync_configs (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id               text NOT NULL UNIQUE,
  form_name             text NOT NULL,
  enabled               boolean NOT NULL DEFAULT true,
  poll_interval_seconds integer NOT NULL DEFAULT 900,
  field_mapping         jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_synced_cursor    text,
  last_synced_at        timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS zoho_form_sync_configs_enabled_idx
  ON zoho_form_sync_configs(enabled)
  WHERE enabled = true;

CREATE TRIGGER zoho_form_sync_configs_set_updated_at
  BEFORE UPDATE ON zoho_form_sync_configs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

INSERT INTO integration_sync_state (integration, healthy)
VALUES ('zoho', true)
ON CONFLICT (integration) DO NOTHING;
