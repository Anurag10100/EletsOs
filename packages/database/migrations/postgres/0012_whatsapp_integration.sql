-- WO-31: WhatsApp Business Cloud API connection metadata and inbound message buffer.

CREATE TABLE IF NOT EXISTS whatsapp_connection_config (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number_id     text NOT NULL UNIQUE,
  business_account_id text,
  display_label       text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER whatsapp_connection_config_set_updated_at
  BEFORE UPDATE ON whatsapp_connection_config
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS whatsapp_inbound_messages (
  message_id        text PRIMARY KEY,
  phone_number_id   text NOT NULL,
  wa_id             text NOT NULL,
  message_type      text NOT NULL,
  body_text         text,
  contact_name      text,
  sent_at           timestamptz NOT NULL,
  published_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS whatsapp_inbound_messages_unpublished_idx
  ON whatsapp_inbound_messages(phone_number_id, sent_at DESC)
  WHERE published_at IS NULL;

INSERT INTO integration_sync_state (integration, healthy)
VALUES ('whatsapp', true)
ON CONFLICT (integration) DO NOTHING;
