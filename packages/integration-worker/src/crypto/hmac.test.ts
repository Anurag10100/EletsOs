import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyHmacSignature } from './hmac.js';

describe('verifyHmacSignature', () => {
  it('accepts a valid HMAC', () => {
    const body = '{"event":"test"}';
    const secret = 'webhook-secret';
    const signature = createHmac('sha256', secret).update(body, 'utf8').digest('hex');
    expect(verifyHmacSignature(body, signature, secret)).toBe(true);
  });

  it('rejects an invalid HMAC', () => {
    expect(verifyHmacSignature('{}', 'deadbeef', 'secret')).toBe(false);
  });
});
