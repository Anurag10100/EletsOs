import bcrypt from 'bcryptjs';
import neo4j from 'neo4j-driver';
import pg from 'pg';
import { loadConfig } from './config.js';
import { isMainModule } from './util/cli.js';

const { Client } = pg;

const DEFAULT_TOPICS = ['AI', 'Fintech', 'Cybersecurity', 'Healthcare', 'GCC'];

/** Idempotently seeds roles, the initial admin user, and default topic tags. */
export async function seed(): Promise<void> {
  const config = loadConfig();

  const client = new Client({ connectionString: config.databaseUrl });
  await client.connect();
  try {
    await client.query(
      `INSERT INTO roles (name, description) VALUES
         ('admin', 'Full access including delete, integration management, role assignment'),
         ('manager', 'Create, read, edit all resources; merge duplicates'),
         ('user', 'Create, read, edit own resources')
       ON CONFLICT (name) DO NOTHING`
    );

    const passwordHash = await bcrypt.hash(config.adminPassword, 12);
    await client.query(
      `INSERT INTO users (email, password_hash, display_name, role, status)
         VALUES ($1, $2, $3, 'admin', 'active')
       ON CONFLICT (email) DO NOTHING`,
      [config.adminEmail.toLowerCase(), passwordHash, config.adminDisplayName]
    );
    console.log(`[seed] roles + admin user (${config.adminEmail}) ensured`);
  } finally {
    await client.end();
  }

  const driver = neo4j.driver(
    config.neo4jUri,
    neo4j.auth.basic(config.neo4jUser, config.neo4jPassword)
  );
  const session = driver.session();
  try {
    for (const topic of DEFAULT_TOPICS) {
      await session.run(
        `MERGE (t:Topic {name: $name})
         ON CREATE SET t.id = randomUUID(), t.createdAt = datetime()`,
        { name: topic }
      );
    }
    console.log(`[seed] default topic tags ensured: ${DEFAULT_TOPICS.join(', ')}`);
  } finally {
    await session.close();
    await driver.close();
  }
}

if (isMainModule(import.meta.url)) {
  seed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
