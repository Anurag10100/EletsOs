import { describe, expect, it } from 'vitest';
import { parseIntegrationDataMessage } from '../integrations/messages.js';

describe('parseIntegrationDataMessage', () => {
  it('parses NormalizedContactRecord payloads', () => {
    const message = parseIntegrationDataMessage({
      type: 'NormalizedContactRecord',
      integration: 'hubspot',
      name: 'Jane Doe',
      email: 'jane@example.com',
      title: 'CEO',
      batchId: 'batch-1',
    });

    expect(message).toEqual({
      type: 'NormalizedContactRecord',
      integration: 'hubspot',
      name: 'Jane Doe',
      email: 'jane@example.com',
      title: 'CEO',
      batchId: 'batch-1',
    });
  });

  it('parses NormalizedOrganizationRecord payloads', () => {
    const message = parseIntegrationDataMessage({
      type: 'NormalizedOrganizationRecord',
      integration: 'hubspot',
      name: 'Acme Corp',
      sector: 'BFSI',
    });

    expect(message?.type).toBe('NormalizedOrganizationRecord');
    expect(message && 'name' in message ? message.name : null).toBe('Acme Corp');
  });

  it('rejects invalid relationship kinds', () => {
    const message = parseIntegrationDataMessage({
      type: 'NormalizedRelationshipRecord',
      integration: 'hubspot',
      fromEmail: 'a@example.com',
      toEmail: 'b@example.com',
      kind: 'invalid_kind',
    });

    expect(message).toBeNull();
  });

  it('parses NormalizedFormSubmission payloads', () => {
    const message = parseIntegrationDataMessage({
      type: 'NormalizedFormSubmission',
      integration: 'zoho',
      externalId: 'sub-1',
      formId: 'form-1',
      submittedAt: '2026-06-08T12:00:00Z',
      fields: { Name: 'Priya Sharma', Email: 'priya@example.com' },
      contactName: 'Priya Sharma',
      email: 'priya@example.com',
    });

    expect(message?.type).toBe('NormalizedFormSubmission');
    expect(message && 'formId' in message ? message.formId : null).toBe('form-1');
  });

  it('parses NormalizedMarketSignal payloads', () => {
    const message = parseIntegrationDataMessage({
      type: 'NormalizedMarketSignal',
      integration: 'linkedin',
      source: 'linkedin',
      externalId: 'post-1',
      title: 'Acme Labs shared an update',
      observedAt: '2026-06-08T12:00:00Z',
    });

    expect(message?.type).toBe('NormalizedMarketSignal');
  });

  it('parses batch completion messages', () => {
    const message = parseIntegrationDataMessage({
      type: 'IntegrationIngestionBatchComplete',
      integration: 'hubspot',
      batchId: 'batch-1',
      recordCount: 42,
    });

    expect(message).toEqual({
      type: 'IntegrationIngestionBatchComplete',
      integration: 'hubspot',
      batchId: 'batch-1',
      recordCount: 42,
    });
  });
});
