import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadConfig } from '../config.js';
import { isMainModule } from '../util/cli.js';
import { runPostgresMigrations } from './runner.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, '../../migrations/postgres');

export async function migratePostgres(): Promise<void> {
  const config = loadConfig();
  const result = await runPostgresMigrations({
    databaseUrl: config.databaseUrl,
    migrationsDir,
  });
  console.log(
    `[migrate:pg] applied ${result.applied.length}, skipped ${result.skipped.length}` +
      (result.applied.length ? ` -> ${result.applied.join(', ')}` : '')
  );
}

if (isMainModule(import.meta.url)) {
  migratePostgres().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
