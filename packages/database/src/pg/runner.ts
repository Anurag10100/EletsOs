import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

/**
 * Returns migration file names with the given extension, numerically/lexically
 * sorted. Pure and DB-free so it can be unit tested.
 */
export async function findMigrationFiles(dir: string, ext = '.sql'): Promise<string[]> {
  const entries = await readdir(dir);
  return entries.filter((name) => name.endsWith(ext)).sort((a, b) => a.localeCompare(b));
}

const MIGRATIONS_TABLE = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name        text PRIMARY KEY,
    applied_at  timestamptz NOT NULL DEFAULT now()
  );
`;

/**
 * Applies every unapplied *.sql file in migrationsDir, each in its own
 * transaction, recording successful migrations in schema_migrations.
 */
export async function runPostgresMigrations(opts: {
  databaseUrl: string;
  migrationsDir: string;
}): Promise<MigrationResult> {
  const client = new Client({ connectionString: opts.databaseUrl });
  await client.connect();
  const applied: string[] = [];
  const skipped: string[] = [];
  try {
    await client.query(MIGRATIONS_TABLE);
    const done = new Set<string>(
      (await client.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map(
        (r) => r.name
      )
    );

    const files = await findMigrationFiles(opts.migrationsDir, '.sql');
    for (const file of files) {
      if (done.has(file)) {
        skipped.push(file);
        continue;
      }
      const sql = await readFile(path.join(opts.migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Postgres migration failed: ${file}: ${(err as Error).message}`);
      }
    }
  } finally {
    await client.end();
  }
  return { applied, skipped };
}
