import { describe, expect, it } from 'vitest';
import { decryptToken, encryptToken } from './tokenEncryption.js';

describe('tokenEncryption', () => {
  const secret = 'dev_oauth_encryption_key_change_me_32b';

  it('roundtrips plaintext', () => {
    const plaintext = 'access-token-abc123';
    const encrypted = encryptToken(plaintext, secret);
    expect(encrypted).not.toContain(plaintext);
    expect(decryptToken(encrypted, secret)).toBe(plaintext);
  });

  it('throws on tampered ciphertext', () => {
    const encrypted = encryptToken('token', secret);
    const [iv, data, tag] = encrypted.split(':');
    const tamperedData = Buffer.from(data!, 'base64');
    tamperedData[0] ^= 0xff;
    const tampered = `${iv}:${tamperedData.toString('base64')}:${tag}`;
    expect(() => decryptToken(tampered, secret)).toThrow();
  });
});
