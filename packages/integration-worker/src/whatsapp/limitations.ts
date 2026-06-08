/** Documented Cloud API access constraints surfaced in admin UI. */
export const WHATSAPP_API_LIMITATIONS = [
  'WhatsApp Business Cloud API only — personal WhatsApp accounts are not supported.',
  'Real-time ingestion relies on Meta webhooks; the Cloud API does not provide a full historical inbox export.',
  'Scheduled sync verifies connectivity and republishes buffered messages from the last 24 hours.',
  'Message history outside the active customer service window may be incomplete or unavailable.',
  'Supported inbound types: text, image (caption), document (filename/caption), audio/video (metadata placeholder).',
  'Outbound messaging is out of scope for this integration.',
] as const;

export const WHATSAPP_CUSTOMER_SERVICE_WINDOW_HOURS = 24;
