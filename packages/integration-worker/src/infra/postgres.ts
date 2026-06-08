import pg from 'pg';

const { Pool } = pg;

export function createPostgresPool(databaseUrl: string): pg.Pool {
  return new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
}

export async function closePostgresPool(pool: pg.Pool): Promise<void> {
  await pool.end();
}
