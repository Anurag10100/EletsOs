import { describe, expect, it } from 'vitest';
import { mapGmailThread } from './mappers.js';

describe('gmail mappers', () => {
  it('maps Gmail threads to NormalizedEmailThread messages', () => {
    const mapped = mapGmailThread({
      id: 'thread-1',
      messages: [
        {
          internalDate: String(Date.parse('2026-06-08T10:00:00Z')),
          payload: {
            headers: [
              { name: 'Subject', value: 'Partnership follow-up' },
              { name: 'From', value: 'Ana Rao <ana@example.com>' },
              { name: 'To', value: 'team@eletsos.com' },
            ],
            mimeType: 'text/plain',
            body: {
              data: Buffer.from('Thanks for the conversation.').toString('base64url'),
            },
          },
        },
      ],
    });

    expect(mapped?.subject).toBe('Partnership follow-up');
    expect(mapped?.participants?.[0]?.email).toBe('ana@example.com');
    expect(mapped?.bodyText).toContain('Thanks for the conversation');
  });
});
