import type { GmailMessage, GmailMessagePart } from './apiClient.js';

export interface NormalizedEmailThreadMessage {
  type: 'NormalizedEmailThread';
  integration: 'gmail';
  batchId?: string;
  threadId: string;
  subject: string;
  bodyText: string;
  participants?: Array<{ email?: string; name?: string }>;
  sentAt?: string;
}

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function headerValue(
  headers: Array<{ name?: string; value?: string }> | undefined,
  name: string
): string | undefined {
  const match = headers?.find((header) => header.name?.toLowerCase() === name.toLowerCase());
  return match?.value;
}

function extractBodyText(part?: GmailMessagePart): string {
  if (!part) {
    return '';
  }
  if (part.mimeType === 'text/plain' && part.body?.data) {
    return decodeBase64Url(part.body.data);
  }
  if (part.parts?.length) {
    for (const child of part.parts) {
      const text = extractBodyText(child);
      if (text) {
        return text;
      }
    }
  }
  if (part.body?.data && part.mimeType?.startsWith('text/')) {
    return decodeBase64Url(part.body.data);
  }
  return '';
}

function parseParticipants(raw: string | undefined): Array<{ email?: string; name?: string }> {
  if (!raw) {
    return [];
  }
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const match = entry.match(/^(?:"?([^"]*)"?\s)?<?([^>]+@[^>]+)>?$/);
      if (!match) {
        return { email: entry };
      }
      return {
        name: match[1]?.trim() || undefined,
        email: match[2]?.trim(),
      };
    });
}

export function mapGmailThread(
  thread: { id: string; messages?: GmailMessage[] },
  batchId?: string
): NormalizedEmailThreadMessage | null {
  const messages = thread.messages ?? [];
  if (messages.length === 0) {
    return null;
  }

  const latest = messages[messages.length - 1]!;
  const headers = latest.payload?.headers;
  const subject = headerValue(headers, 'Subject') ?? 'Email thread';
  const bodyText =
    extractBodyText(latest.payload) ||
    messages.map((message) => extractBodyText(message.payload)).filter(Boolean).join('\n\n');

  const participants = [
    ...parseParticipants(headerValue(headers, 'From')),
    ...parseParticipants(headerValue(headers, 'To')),
    ...parseParticipants(headerValue(headers, 'Cc')),
  ];

  const sentAt = latest.internalDate
    ? new Date(Number(latest.internalDate)).toISOString()
    : undefined;

  return {
    type: 'NormalizedEmailThread',
    integration: 'gmail',
    batchId,
    threadId: thread.id,
    subject,
    bodyText: bodyText.trim() || subject,
    participants,
    sentAt,
  };
}
