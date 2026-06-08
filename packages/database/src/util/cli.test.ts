import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isMainModule } from './cli.js';

describe('isMainModule', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('matches when argv[1] resolves to the module URL (relative invocation)', () => {
    const abs = path.resolve('src/migrate.ts');
    vi.stubGlobal('process', { ...process, argv: ['node', 'src/migrate.ts'] });
    expect(isMainModule(pathToFileURL(abs).href)).toBe(true);
  });

  it('does not match a different module', () => {
    vi.stubGlobal('process', { ...process, argv: ['node', 'src/migrate.ts'] });
    expect(isMainModule(pathToFileURL(path.resolve('src/seed.ts')).href)).toBe(false);
  });

  it('returns false when argv[1] is missing', () => {
    vi.stubGlobal('process', { ...process, argv: ['node'] });
    expect(isMainModule('file:///whatever.ts')).toBe(false);
  });
});
