import type { ZohoFormFieldMapping } from './formConfigRepository.js';
import type { ZohoSubmission } from './apiClient.js';

export interface NormalizedFormSubmissionMessage {
  type: 'NormalizedFormSubmission';
  integration: 'zoho';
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

export interface NormalizedContactRecordMessage {
  type: 'NormalizedContactRecord';
  integration: 'zoho';
  batchId?: string;
  externalId: string;
  name: string;
  email?: string;
  organizationName?: string;
}

function fieldValue(
  fields: Record<string, unknown>,
  mappingKey: string | undefined
): string | undefined {
  if (!mappingKey) {
    return undefined;
  }
  const value = fields[mappingKey];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string') {
    return value.trim() || undefined;
  }
  if (Array.isArray(value)) {
    const first = value[0];
    return typeof first === 'string' ? first.trim() || undefined : String(first);
  }
  return String(value);
}

function normalizeFields(raw: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!raw) {
    return {};
  }
  return { ...raw };
}

export function mapZohoSubmission(
  submission: ZohoSubmission,
  formId: string,
  formName: string,
  fieldMapping: ZohoFormFieldMapping,
  batchId?: string
): {
  submission: NormalizedFormSubmissionMessage;
  contact: NormalizedContactRecordMessage | null;
} {
  const fields = normalizeFields(submission.data);
  const contactName = fieldValue(fields, fieldMapping.contactName);
  const email = fieldValue(fields, fieldMapping.email);
  const organizationName = fieldValue(fields, fieldMapping.organizationName);
  const eventAssociation = fieldValue(fields, fieldMapping.eventAssociation);
  const submittedAt = submission.added_time ?? new Date().toISOString();

  const submissionMessage: NormalizedFormSubmissionMessage = {
    type: 'NormalizedFormSubmission',
    integration: 'zoho',
    batchId,
    externalId: submission.submission_id,
    formId,
    formName,
    submittedAt,
    fields,
    contactName,
    email,
    organizationName,
    eventAssociation,
  };

  const contact =
    contactName || email
      ? {
          type: 'NormalizedContactRecord' as const,
          integration: 'zoho' as const,
          batchId,
          externalId: submission.submission_id,
          name: contactName ?? email ?? 'Unknown',
          email,
          organizationName,
        }
      : null;

  return { submission: submissionMessage, contact };
}

export function submissionCursor(submission: ZohoSubmission): string {
  return submission.submission_id;
}

export function isSubmissionAfterCursor(
  submission: ZohoSubmission,
  cursor: string | null
): boolean {
  if (!cursor) {
    return true;
  }
  return submission.submission_id > cursor;
}
