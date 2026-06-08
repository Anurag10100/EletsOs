import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadConfig } from '../config.js';
import { isMainModule } from '../util/cli.js';
import { runNeo4jMigrations } from './runner.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, '../../migrations/neo4j');

export async function migrateNeo4j(): Promise<void> {
  const config = loadConfig();
  const result = await runNeo4jMigrations({
    uri: config.neo4jUri,
    user: config.neo4jUser,
    password: config.neo4jPassword,
    migrationsDir,
  });
  console.log(
    `[migrate:neo4j] applied ${result.applied.length}, skipped ${result.skipped.length}` +
      (result.applied.length ? ` -> ${result.applied.join(', ')}` : '')
  );
}

if (isMainModule(import.meta.url)) {
  migrateNeo4j().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
