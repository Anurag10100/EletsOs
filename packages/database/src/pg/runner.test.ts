import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { findMigrationFiles } from './runner.js';

describe('findMigrationFiles', () => {
  const created: string[] = [];

  afterAll(() => {
    // tmp dirs are cleaned by the OS; nothing to do.
    created.length = 0;
  });

  it('returns only .sql files in sorted order, ignoring others', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'eletsos-pg-'));
    created.push(dir);
    await writeFile(path.join(dir, '0002_add.sql'), '-- 2');
    await writeFile(path.join(dir, '0001_init.sql'), '-- 1');
    await writeFile(path.join(dir, '0010_more.sql'), '-- 10');
    await writeFile(path.join(dir, 'README.md'), '# not a migration');
    await writeFile(path.join(dir, 'notes.txt'), 'ignore');

    const files = await findMigrationFiles(dir, '.sql');
    expect(files).toEqual(['0001_init.sql', '0002_add.sql', '0010_more.sql']);
  });
});
