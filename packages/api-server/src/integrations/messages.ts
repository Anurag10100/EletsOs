import { isRelationshipKind } from '../graph/relationshipRepository.js';
import type { GraphRelationshipKind } from '../graph/types.js';

export const INTEGRATION_DATA_QUEUE = 'integration-data' as const;

export const INTEGRATION_MESSAGE_TYPES = [
  'NormalizedContactRecord',
  'NormalizedOrganizationRecord',
  'NormalizedRelationshipRecord',
  'NormalizedDealRecord',
  'NormalizedEmailThread',
  'NormalizedMessageThread',
  'NormalizedFormSubmission',
  'NormalizedLinkedInProfile',
  'NormalizedMarketSignal',
  'IntegrationIngestionBatchComplete',
  'SyncTriggerAcknowledged',
] as const;

export type IntegrationMessageType = (typeof INTEGRATION_MESSAGE_TYPES)[number];

export interface NormalizedContactRecord {
  type: 'NormalizedContactRecord';
  integration: string;
  batchId?: string;
  externalId?: string;
  name: string;
  email?: string;
  title?: string;
  organizationName?: string;
}

export interface NormalizedOrganizationRecord {
  type: 'NormalizedOrganizationRecord';
  integration: string;
  batchId?: string;
  externalId?: string;
  name: string;
  website?: string;
  sector?: string;
}

export interface NormalizedRelationshipRecord {
  type: 'NormalizedRelationshipRecord';
  integration: string;
  batchId?: string;
  fromPersonId?: string;
  toPersonId?: string;
  fromEmail?: string;
  fromName?: string;
  toEmail?: string;
  toName?: string;
  toOrganizationName?: string;
  kind: GraphRelationshipKind;
}

export interface IntegrationIngestionBatchComplete {
  type: 'IntegrationIngestionBatchComplete';
  integration: string;
  batchId: string;
  recordCount?: number;
}

export interface SyncTriggerAcknowledged {
  type: 'SyncTriggerAcknowledged';
  integration: string;
  scope?: string;
  jobId?: string;
  processedAt?: string;
}

export interface IntegrationParticipant {
  email?: string;
  name?: string;
}

export interface NormalizedDealRecord {
  type: 'NormalizedDealRecord';
  integration: string;
  batchId?: string;
  externalId: string;
  idempotencyKey?: string;
  name: string;
  stage: string;
  amount?: number | null;
  eventId?: string;
  organizationId?: string;
  ownerEmail?: string;
  hubspotUpdatedAt: string;
  lastActivityAt?: string;
}

export interface NormalizedEmailThread {
  type: 'NormalizedEmailThread';
  integration: string;
  batchId?: string;
  threadId: string;
  subject: string;
  bodyText: string;
  participants?: IntegrationParticipant[];
  sentAt?: string;
}

export interface NormalizedMessageThread {
  type: 'NormalizedMessageThread';
  integration: string;
  batchId?: string;
  threadId: string;
  title?: string;
  participants?: IntegrationParticipant[];
  messages?: Array<{ body: string; sentAt?: string; senderName?: string }>;
  sentAt?: string;
}

export interface ZohoFormFieldMapping {
  contactName?: string;
  email?: string;
  organizationName?: string;
  eventAssociation?: string;
}

export interface NormalizedFormSubmission {
  type: 'NormalizedFormSubmission';
  integration: string;
  batchId?: string;
  externalId: string;
  formId: string;
  formName?: string;
  submittedAt: string;
  fields: Record<string, unknown>;
  contactName?: string;
  email?: string;
  organizationName?: string;
  eventAssociation?: string;
}

export interface NormalizedLinkedInProfile {
  type: 'NormalizedLinkedInProfile';
  integration: string;
  batchId?: string;
  externalId: string;
  personId?: string;
  name: string;
  email?: string;
  headline?: string;
  organizationName?: string;
  profileUrl?: string;
  matchedEmail?: string;
}

export interface NormalizedMarketSignal {
  type: 'NormalizedMarketSignal';
  integration: string;
  batchId?: string;
  source: string;
  externalId: string;
  title: string;
  body?: string;
  vertical?: string;
  observedAt: string;
  organizationName?: string;
  organizationId?: string;
}

export type IntegrationDataMessage =
  | NormalizedContactRecord
  | NormalizedOrganizationRecord
  | NormalizedRelationshipRecord
  | NormalizedDealRecord
  | NormalizedEmailThread
  | NormalizedMessageThread
  | NormalizedFormSubmission
  | NormalizedLinkedInProfile
  | NormalizedMarketSignal
  | IntegrationIngestionBatchComplete
  | SyncTriggerAcknowledged;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseIntegrationDataMessage(data: unknown): IntegrationDataMessage | null {
  if (!isObject(data) || typeof data.type !== 'string') {
    return null;
  }

  switch (data.type) {
    case 'NormalizedContactRecord':
      if (typeof data.integration !== 'string' || typeof data.name !== 'string') {
        return null;
      }
      return {
        type: 'NormalizedContactRecord',
        integration: data.integration,
        batchId: typeof data.batchId === 'string' ? data.batchId : undefined,
        externalId: typeof data.externalId === 'string' ? data.externalId : undefined,
        name: data.name,
        email: typeof data.email === 'string' ? data.email : undefined,
        title: typeof data.title === 'string' ? data.title : undefined,
        organizationName:
          typeof data.organizationName === 'string' ? data.organizationName : undefined,
      };
    case 'NormalizedOrganizationRecord':
      if (typeof data.integration !== 'string' || typeof data.name !== 'string') {
        return null;
      }
      return {
        type: 'NormalizedOrganizationRecord',
        integration: data.integration,
        batchId: typeof data.batchId === 'string' ? data.batchId : undefined,
        externalId: typeof data.externalId === 'string' ? data.externalId : undefined,
        name: data.name,
        website: typeof data.website === 'string' ? data.website : undefined,
        sector: typeof data.sector === 'string' ? data.sector : undefined,
      };
    case 'NormalizedRelationshipRecord':
      if (typeof data.integration !== 'string' || typeof data.kind !== 'string') {
        return null;
      }
      if (!isRelationshipKind(data.kind)) {
        return null;
      }
      return {
        type: 'NormalizedRelationshipRecord',
        integration: data.integration,
        batchId: typeof data.batchId === 'string' ? data.batchId : undefined,
        fromPersonId: typeof data.fromPersonId === 'string' ? data.fromPersonId : undefined,
        toPersonId: typeof data.toPersonId === 'string' ? data.toPersonId : undefined,
        fromEmail: typeof data.fromEmail === 'string' ? data.fromEmail : undefined,
        fromName: typeof data.fromName === 'string' ? data.fromName : undefined,
        toEmail: typeof data.toEmail === 'string' ? data.toEmail : undefined,
        toName: typeof data.toName === 'string' ? data.toName : undefined,
        toOrganizationName:
          typeof data.toOrganizationName === 'string' ? data.toOrganizationName : undefined,
        kind: data.kind,
      };
    case 'IntegrationIngestionBatchComplete':
      if (typeof data.integration !== 'string' || typeof data.batchId !== 'string') {
        return null;
      }
      return {
        type: 'IntegrationIngestionBatchComplete',
        integration: data.integration,
        batchId: data.batchId,
        recordCount: typeof data.recordCount === 'number' ? data.recordCount : undefined,
      };
    case 'SyncTriggerAcknowledged':
      if (typeof data.integration !== 'string') {
        return null;
      }
      return {
        type: 'SyncTriggerAcknowledged',
        integration: data.integration,
        scope: typeof data.scope === 'string' ? data.scope : undefined,
        jobId: typeof data.jobId === 'string' ? data.jobId : undefined,
        processedAt: typeof data.processedAt === 'string' ? data.processedAt : undefined,
      };
    case 'NormalizedDealRecord':
      if (
        typeof data.integration !== 'string' ||
        typeof data.externalId !== 'string' ||
        typeof data.name !== 'string' ||
        typeof data.stage !== 'string' ||
        typeof data.hubspotUpdatedAt !== 'string'
      ) {
        return null;
      }
      return {
        type: 'NormalizedDealRecord',
        integration: data.integration,
        batchId: typeof data.batchId === 'string' ? data.batchId : undefined,
        externalId: data.externalId,
        idempotencyKey: typeof data.idempotencyKey === 'string' ? data.idempotencyKey : undefined,
        name: data.name,
        stage: data.stage,
        amount: typeof data.amount === 'number' ? data.amount : null,
        eventId: typeof data.eventId === 'string' ? data.eventId : undefined,
        organizationId: typeof data.organizationId === 'string' ? data.organizationId : undefined,
        ownerEmail: typeof data.ownerEmail === 'string' ? data.ownerEmail : undefined,
        hubspotUpdatedAt: data.hubspotUpdatedAt,
        lastActivityAt: typeof data.lastActivityAt === 'string' ? data.lastActivityAt : undefined,
      };
    case 'NormalizedEmailThread':
      if (
        typeof data.integration !== 'string' ||
        typeof data.threadId !== 'string' ||
        typeof data.subject !== 'string' ||
        typeof data.bodyText !== 'string'
      ) {
        return null;
      }
      return {
        type: 'NormalizedEmailThread',
        integration: data.integration,
        batchId: typeof data.batchId === 'string' ? data.batchId : undefined,
        threadId: data.threadId,
        subject: data.subject,
        bodyText: data.bodyText,
        participants: parseParticipants(data.participants),
        sentAt: typeof data.sentAt === 'string' ? data.sentAt : undefined,
      };
    case 'NormalizedMessageThread':
      if (typeof data.integration !== 'string' || typeof data.threadId !== 'string') {
        return null;
      }
      return {
        type: 'NormalizedMessageThread',
        integration: data.integration,
        batchId: typeof data.batchId === 'string' ? data.batchId : undefined,
        threadId: data.threadId,
        title: typeof data.title === 'string' ? data.title : undefined,
        participants: parseParticipants(data.participants),
        messages: parseMessages(data.messages),
        sentAt: typeof data.sentAt === 'string' ? data.sentAt : undefined,
      };
    case 'NormalizedFormSubmission':
      if (
        typeof data.integration !== 'string' ||
        typeof data.externalId !== 'string' ||
        typeof data.formId !== 'string' ||
        typeof data.submittedAt !== 'string' ||
        !isObject(data.fields)
      ) {
        return null;
      }
      return {
        type: 'NormalizedFormSubmission',
        integration: data.integration,
        batchId: typeof data.batchId === 'string' ? data.batchId : undefined,
        externalId: data.externalId,
        formId: data.formId,
        formName: typeof data.formName === 'string' ? data.formName : undefined,
        submittedAt: data.submittedAt,
        fields: data.fields,
        contactName: typeof data.contactName === 'string' ? data.contactName : undefined,
        email: typeof data.email === 'string' ? data.email : undefined,
        organizationName:
          typeof data.organizationName === 'string' ? data.organizationName : undefined,
        eventAssociation:
          typeof data.eventAssociation === 'string' ? data.eventAssociation : undefined,
      };
    case 'NormalizedLinkedInProfile':
      if (
        typeof data.integration !== 'string' ||
        typeof data.externalId !== 'string' ||
        typeof data.name !== 'string'
      ) {
        return null;
      }
      return {
        type: 'NormalizedLinkedInProfile',
        integration: data.integration,
        batchId: typeof data.batchId === 'string' ? data.batchId : undefined,
        externalId: data.externalId,
        personId: typeof data.personId === 'string' ? data.personId : undefined,
        name: data.name,
        email: typeof data.email === 'string' ? data.email : undefined,
        headline: typeof data.headline === 'string' ? data.headline : undefined,
        organizationName:
          typeof data.organizationName === 'string' ? data.organizationName : undefined,
        profileUrl: typeof data.profileUrl === 'string' ? data.profileUrl : undefined,
        matchedEmail: typeof data.matchedEmail === 'string' ? data.matchedEmail : undefined,
      };
    case 'NormalizedMarketSignal':
      if (
        typeof data.integration !== 'string' ||
        typeof data.source !== 'string' ||
        typeof data.externalId !== 'string' ||
        typeof data.title !== 'string' ||
        typeof data.observedAt !== 'string'
      ) {
        return null;
      }
      return {
        type: 'NormalizedMarketSignal',
        integration: data.integration,
        batchId: typeof data.batchId === 'string' ? data.batchId : undefined,
        source: data.source,
        externalId: data.externalId,
        title: data.title,
        body: typeof data.body === 'string' ? data.body : undefined,
        vertical: typeof data.vertical === 'string' ? data.vertical : undefined,
        observedAt: data.observedAt,
        organizationName:
          typeof data.organizationName === 'string' ? data.organizationName : undefined,
        organizationId: typeof data.organizationId === 'string' ? data.organizationId : undefined,
      };
    default:
      return null;
  }
}

function parseParticipants(value: unknown): IntegrationParticipant[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  return value
    .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
    .map((entry) => ({
      email: typeof entry.email === 'string' ? entry.email : undefined,
      name: typeof entry.name === 'string' ? entry.name : undefined,
    }));
}

function parseMessages(
  value: unknown
): Array<{ body: string; sentAt?: string; senderName?: string }> | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  return value
    .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
    .filter((entry) => typeof entry.body === 'string')
    .map((entry) => ({
      body: entry.body as string,
      sentAt: typeof entry.sentAt === 'string' ? entry.sentAt : undefined,
      senderName: typeof entry.senderName === 'string' ? entry.senderName : undefined,
    }));
}
