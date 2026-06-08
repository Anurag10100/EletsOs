import { migratePostgres } from './pg/migrate.js';
import { migrateNeo4j } from './neo4j/migrate.js';
import { isMainModule } from './util/cli.js';

/** Runs PostgreSQL migrations, then Neo4j migrations. */
export async function migrateAll(): Promise<void> {
  await migratePostgres();
  await migrateNeo4j();
}

if (isMainModule(import.meta.url)) {
  migrateAll().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
