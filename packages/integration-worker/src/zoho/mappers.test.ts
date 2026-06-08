import { describe, expect, it } from 'vitest';
import { mapZohoSubmission } from './mappers.js';

describe('zoho mappers', () => {
  it('maps Zoho submissions using field mapping', () => {
    const mapped = mapZohoSubmission(
      {
        submission_id: 'sub-100',
        added_time: '2026-06-08T12:00:00Z',
        data: {
          Name: 'Priya Sharma',
          Email: 'priya@example.com',
          Company: 'Acme Labs',
          Event: 'World AI Summit',
        },
      },
      'form-1',
      'Delegate Registration',
      {
        contactName: 'Name',
        email: 'Email',
        organizationName: 'Company',
        eventAssociation: 'Event',
      },
      'batch-1'
    );

    expect(mapped.submission.contactName).toBe('Priya Sharma');
    expect(mapped.submission.eventAssociation).toBe('World AI Summit');
    expect(mapped.contact?.name).toBe('Priya Sharma');
    expect(mapped.contact?.organizationName).toBe('Acme Labs');
  });
});
