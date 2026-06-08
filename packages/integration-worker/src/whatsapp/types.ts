export interface WhatsappWebhookMessage {
  from: string;
  id: string;
  timestamp: string;
  type: string;
  text?: { body?: string };
  image?: { caption?: string; id?: string };
  document?: { caption?: string; filename?: string; id?: string };
  audio?: { id?: string };
  video?: { caption?: string; id?: string };
  sticker?: { id?: string };
  location?: { latitude?: number; longitude?: number };
  contacts?: Array<{ name?: { formatted_name?: string } }>;
}

export interface WhatsappWebhookContact {
  profile?: { name?: string };
  wa_id?: string;
}

export interface WhatsappWebhookChangeValue {
  messaging_product?: string;
  metadata?: { phone_number_id?: string; display_phone_number?: string };
  contacts?: WhatsappWebhookContact[];
  messages?: WhatsappWebhookMessage[];
  statuses?: Array<{ id: string; status: string; timestamp: string }>;
}

export interface WhatsappWebhookChange {
  field?: string;
  value?: WhatsappWebhookChangeValue;
}

export interface WhatsappWebhookEntry {
  id?: string;
  changes?: WhatsappWebhookChange[];
}

export interface WhatsappWebhookPayload {
  object?: string;
  entry?: WhatsappWebhookEntry[];
}

export interface WhatsappPhoneNumberDetails {
  id: string;
  display_phone_number?: string;
  verified_name?: string;
}
