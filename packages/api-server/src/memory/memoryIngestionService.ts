import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import type {
  NormalizedEmailThread,
  NormalizedFormSubmission,
  NormalizedMessageThread,
} from '../integrations/messages.js';
import {
  applyProposedLinks,
  proposeEntityLinksFromParticipants,
} from './memoryEntityLinker.js';
import { upsertIntegrationMemoryItem } from './memoryItemRepository.js';
import type { MemoryContentType } from './types.js';

export async function ingestEmailThread(
  pool: pg.Pool,
  neo4j: Driver,
  message: NormalizedEmailThread
): Promise<string> {
  const item = await upsertIntegrationMemoryItem(pool, {
    title: message.subject.trim() || 'Email thread',
    contentType: 'email',
    source: message.integration,
    sourceExternalId: message.threadId,
    content: message.bodyText,
    contentAt: message.sentAt ?? null,
  });

  const proposals = await proposeEntityLinksFromParticipants(neo4j, message.participants ?? []);
  await applyProposedLinks(pool, item.id, proposals);
  return item.id;
}

export async function ingestFormSubmission(
  pool: pg.Pool,
  neo4j: Driver,
  message: NormalizedFormSubmission
): Promise<string> {
  const title =
    message.formName?.trim() ||
    `Form submission ${message.externalId.slice(0, 8)}`;
  const fieldLines = Object.entries(message.fields)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join('\n');

  const item = await upsertIntegrationMemoryItem(pool, {
    title,
    contentType: 'form',
    source: message.integration,
    sourceExternalId: message.externalId,
    content: fieldLines,
    contentAt: message.submittedAt,
  });

  const participants =
    message.contactName || message.email
      ? [{ name: message.contactName, email: message.email }]
      : [];

  const proposals = await proposeEntityLinksFromParticipants(neo4j, participants);
  await applyProposedLinks(pool, item.id, proposals);
  return item.id;
}

export async function ingestMessageThread(
  pool: pg.Pool,
  neo4j: Driver,
  message: NormalizedMessageThread
): Promise<string> {
  const transcript =
    message.messages?.map((entry) => {
      const prefix = entry.senderName ? `${entry.senderName}: ` : '';
      return `${prefix}${entry.body}`;
    }).join('\n') ?? '';

  const item = await upsertIntegrationMemoryItem(pool, {
    title: message.title?.trim() || 'Message thread',
    contentType: 'message',
    source: message.integration,
    sourceExternalId: message.threadId,
    content: transcript,
    transcript,
    contentAt: message.sentAt ?? message.messages?.[0]?.sentAt ?? null,
  });

  const proposals = await proposeEntityLinksFromParticipants(neo4j, message.participants ?? []);
  await applyProposedLinks(pool, item.id, proposals);
  return item.id;
}

export function contentTypeLabel(contentType: MemoryContentType): string {
  switch (contentType) {
    case 'document':
      return 'Document';
    case 'email':
      return 'Email';
    case 'message':
      return 'Message';
    case 'form':
      return 'Form submission';
    case 'audio':
      return 'Audio';
    case 'video':
      return 'Video';
    case 'note':
      return 'Note';
    default:
      return contentType;
  }
}
