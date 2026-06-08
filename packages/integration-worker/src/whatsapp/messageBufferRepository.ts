import type pg from 'pg';

export interface BufferedWhatsappMessage {
  messageId: string;
  phoneNumberId: string;
  waId: string;
  messageType: string;
  bodyText: string | null;
  contactName: string | null;
  sentAt: string;
}

interface BufferedRow {
  message_id: string;
  phone_number_id: string;
  wa_id: string;
  message_type: string;
  body_text: string | null;
  contact_name: string | null;
  sent_at: string;
}

function mapRow(row: BufferedRow): BufferedWhatsappMessage {
  return {
    messageId: row.message_id,
    phoneNumberId: row.phone_number_id,
    waId: row.wa_id,
    messageType: row.message_type,
    bodyText: row.body_text,
    contactName: row.contact_name,
    sentAt: row.sent_at,
  };
}

export async function bufferWhatsappMessage(
  pool: pg.Pool,
  input: {
    messageId: string;
    phoneNumberId: string;
    waId: string;
    messageType: string;
    bodyText: string | null;
    contactName: string | null;
    sentAt: string;
  }
): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO whatsapp_inbound_messages (
       message_id, phone_number_id, wa_id, message_type, body_text, contact_name, sent_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (message_id) DO NOTHING`,
    [
      input.messageId,
      input.phoneNumberId,
      input.waId,
      input.messageType,
      input.bodyText,
      input.contactName,
      input.sentAt,
    ]
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listUnpublishedWhatsappMessages(
  pool: pg.Pool,
  phoneNumberId: string,
  sinceIso: string
): Promise<BufferedWhatsappMessage[]> {
  const result = await pool.query<BufferedRow>(
    `SELECT message_id, phone_number_id, wa_id, message_type, body_text, contact_name, sent_at
     FROM whatsapp_inbound_messages
     WHERE phone_number_id = $1
       AND published_at IS NULL
       AND sent_at >= $2::timestamptz
     ORDER BY sent_at ASC`,
    [phoneNumberId, sinceIso]
  );
  return result.rows.map(mapRow);
}

export async function markWhatsappMessagePublished(
  pool: pg.Pool,
  messageId: string
): Promise<void> {
  await pool.query(
    `UPDATE whatsapp_inbound_messages SET published_at = now() WHERE message_id = $1`,
    [messageId]
  );
}
