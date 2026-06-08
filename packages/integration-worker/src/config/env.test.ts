import { afterEach, describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
});

describe('integration-worker env loader', () => {
  it('applies development defaults', () => {
    delete process.env.NODE_ENV;
    delete process.env.WEBHOOK_PORT;
    const env = loadEnv();
    expect(env.NODE_ENV).toBe('development');
    expect(env.WEBHOOK_PORT).toBe(4100);
    expect(env.REDIS_URL).toContain('redis://');
  });

  it('throws on a non-integer port', () => {
    process.env.WEBHOOK_PORT = 'not-a-number';
    expect(() => loadEnv()).toThrow(/WEBHOOK_PORT must be an integer/);
  });
});
