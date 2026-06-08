import { describe, expect, it } from 'vitest';
import { mapWhatsappMessage } from './mappers.js';

describe('whatsapp mappers', () => {
  it('maps text messages to NormalizedMessageThread', () => {
    const mapped = mapWhatsappMessage(
      {
        id: 'wamid.abc',
        from: '919876543210',
        timestamp: String(Math.floor(Date.parse('2026-06-08T12:00:00Z') / 1000)),
        type: 'text',
        text: { body: 'Interested in the summit pass.' },
      },
      'phone-1',
      [{ wa_id: '919876543210', profile: { name: 'Ravi Kumar' } }],
      'batch-1'
    );

    expect(mapped.threadId).toBe('phone-1:919876543210');
    expect(mapped.messages?.[0]?.body).toBe('Interested in the summit pass.');
    expect(mapped.participants?.[0]?.name).toBe('Ravi Kumar');
  });
});
