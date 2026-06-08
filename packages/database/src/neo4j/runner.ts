import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import neo4j, { type Driver } from 'neo4j-driver';

export interface Neo4jMigrationResult {
  applied: string[];
  skipped: string[];
}

export async function findCypherFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir);
  return entries.filter((name) => name.endsWith('.cypher')).sort((a, b) => a.localeCompare(b));
}

/**
 * Splits a .cypher file into individual statements. Strips line comments
 * (`// ...`) and blank statements. Pure and DB-free for unit testing.
 */
export function splitCypherStatements(content: string): string[] {
  const withoutComments = content
    .split('\n')
    .map((line) => {
      const idx = line.indexOf('//');
      return idx >= 0 ? line.slice(0, idx) : line;
    })
    .join('\n');

  return withoutComments
    .split(';')
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0);
}

/**
 * Applies every unapplied *.cypher file in migrationsDir, tracking applied
 * files as (:_Migration {name}) nodes for idempotency.
 */
export async function runNeo4jMigrations(opts: {
  uri: string;
  user: string;
  password: string;
  migrationsDir: string;
}): Promise<Neo4jMigrationResult> {
  const driver: Driver = neo4j.driver(
    opts.uri,
    neo4j.auth.basic(opts.user, opts.password)
  );
  const applied: string[] = [];
  const skipped: string[] = [];
  const session = driver.session();
  try {
    await session.run(
      'CREATE CONSTRAINT migration_name_unique IF NOT EXISTS FOR (m:_Migration) REQUIRE m.name IS UNIQUE'
    );
    const doneResult = await session.run('MATCH (m:_Migration) RETURN m.name AS name');
    const done = new Set<string>(doneResult.records.map((r) => r.get('name') as string));

    const files = await findCypherFiles(opts.migrationsDir);
    for (const file of files) {
      if (done.has(file)) {
        skipped.push(file);
        continue;
      }
      const content = await readFile(path.join(opts.migrationsDir, file), 'utf8');
      for (const statement of splitCypherStatements(content)) {
        await session.run(statement);
      }
      await session.run('CREATE (m:_Migration {name: $name, appliedAt: datetime()})', {
        name: file,
      });
      applied.push(file);
    }
  } finally {
    await session.close();
    await driver.close();
  }
  return { applied, skipped };
}
