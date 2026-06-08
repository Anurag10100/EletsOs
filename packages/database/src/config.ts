/**
 * Typed configuration for database provisioning, migrations, and seeding.
 */

export interface DatabaseConfig {
  databaseUrl: string;
  neo4jUri: string;
  neo4jUser: string;
  neo4jPassword: string;
  redisQueueUrl: string;
  redisCacheUrl: string;
  adminEmail: string;
  adminPassword: string;
  adminDisplayName: string;
}

function envOr(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

export function loadConfig(): DatabaseConfig {
  return {
    databaseUrl: envOr('DATABASE_URL', 'postgresql://eletsos:eletsos@localhost:5432/eletsos'),
    neo4jUri: envOr('NEO4J_URI', 'bolt://localhost:7687'),
    neo4jUser: envOr('NEO4J_USER', 'neo4j'),
    neo4jPassword: envOr('NEO4J_PASSWORD', 'eletsos_dev_password'),
    redisQueueUrl: envOr('REDIS_URL', 'redis://localhost:6379/0'),
    redisCacheUrl: envOr('REDIS_CACHE_URL', 'redis://localhost:6379/1'),
    adminEmail: envOr('ADMIN_EMAIL', 'admin@eletsos.local'),
    adminPassword: envOr('ADMIN_PASSWORD', 'ChangeMe123!'),
    adminDisplayName: envOr('ADMIN_DISPLAY_NAME', 'EletsOS Admin'),
  };
}
