import type { WhatsappWebhookContact, WhatsappWebhookMessage } from './types.js';

export interface NormalizedMessageThreadMessage {
  type: 'NormalizedMessageThread';
  integration: 'whatsapp';
  batchId?: string;
  threadId: string;
  title?: string;
  participants?: Array<{ email?: string; name?: string }>;
  messages?: Array<{ body: string; sentAt?: string; senderName?: string }>;
  sentAt?: string;
}

function extractMessageBody(message: WhatsappWebhookMessage): string {
  switch (message.type) {
    case 'text':
      return message.text?.body?.trim() ?? '';
    case 'image':
      return message.image?.caption?.trim() || '[Image message]';
    case 'document':
      return (
        message.document?.caption?.trim() ||
        message.document?.filename?.trim() ||
        '[Document message]'
      );
    case 'audio':
      return '[Audio message]';
    case 'video':
      return message.video?.caption?.trim() || '[Video message]';
    case 'sticker':
      return '[Sticker message]';
    case 'location':
      if (message.location?.latitude !== undefined && message.location?.longitude !== undefined) {
        return `Location: ${message.location.latitude}, ${message.location.longitude}`;
      }
      return '[Location message]';
    default:
      return `[Unsupported message type: ${message.type}]`;
  }
}

function resolveContactName(
  waId: string,
  contacts: WhatsappWebhookContact[] | undefined
): string | undefined {
  const match = contacts?.find((contact) => contact.wa_id === waId);
  return match?.profile?.name?.trim() || undefined;
}

export function mapWhatsappMessage(
  message: WhatsappWebhookMessage,
  phoneNumberId: string,
  contacts: WhatsappWebhookContact[] | undefined,
  batchId?: string
): NormalizedMessageThreadMessage {
  const contactName = resolveContactName(message.from, contacts);
  const body = extractMessageBody(message);
  const sentAt = new Date(Number(message.timestamp) * 1000).toISOString();
  const title = contactName
    ? `WhatsApp · ${contactName}`
    : `WhatsApp · ${message.from}`;

  return {
    type: 'NormalizedMessageThread',
    integration: 'whatsapp',
    batchId,
    threadId: `${phoneNumberId}:${message.from}`,
    title,
    participants: [{ name: contactName ?? message.from }],
    messages: [{ body, sentAt, senderName: contactName }],
    sentAt,
  };
}
