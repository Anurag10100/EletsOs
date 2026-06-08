import { describe, expect, it } from 'vitest';
import { mapLinkedInProfile, mapOrganizationPostToSignal } from './mappers.js';

describe('linkedin mappers', () => {
  it('maps LinkedIn profiles for ecosystem contacts', () => {
    const mapped = mapLinkedInProfile(
      {
        id: 'person-1',
        name: 'Ana Rao',
        email: 'ana@example.com',
        linkedinId: 'abc123',
      },
      { sub: 'abc123', name: 'Ana Rao', email: 'ana@example.com' },
      'batch-1'
    );

    expect(mapped.personId).toBe('person-1');
    expect(mapped.externalId).toBe('abc123');
    expect(mapped.matchedEmail).toBe('ana@example.com');
  });

  it('maps organization posts to market signals', () => {
    const mapped = mapOrganizationPostToSignal(
      { id: 'org-1', name: 'Acme Labs', sector: 'BFSI', linkedinOrganizationId: '12345' },
      {
        id: 'post-1',
        author: 'urn:li:organization:12345',
        commentary: 'Launching our annual innovation summit.',
        createdAt: '2026-06-08T12:00:00Z',
      },
      'batch-1'
    );

    expect(mapped.source).toBe('linkedin');
    expect(mapped.vertical).toBe('BFSI');
    expect(mapped.title).toContain('Acme Labs');
  });
});
