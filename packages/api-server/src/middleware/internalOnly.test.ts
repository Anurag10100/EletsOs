import { describe, expect, it } from 'vitest';
import { ipMatchesCidr, isIpAllowed } from './internalOnly.js';

describe('internalOnly CIDR matching', () => {
  it('matches loopback', () => {
    expect(ipMatchesCidr('127.0.0.1', '127.0.0.1/32')).toBe(true);
  });

  it('matches an address inside a private range', () => {
    expect(ipMatchesCidr('10.20.30.40', '10.0.0.0/8')).toBe(true);
  });

  it('rejects a public address outside allowed ranges', () => {
    expect(isIpAllowed('203.0.113.50', ['127.0.0.1/32', '10.0.0.0/8'])).toBe(false);
  });

  it('normalizes IPv4-mapped IPv6 addresses', () => {
    expect(isIpAllowed('::ffff:10.0.0.5', ['10.0.0.0/8'])).toBe(true);
  });
});
