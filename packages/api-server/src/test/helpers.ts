import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import type { Redis } from 'ioredis';
import type { AppDependencies } from './types/deps.js';
import type { ApiServerEnv } from './config/env.js';

/** Builds mock infra for unit tests (no live database connections). */
export function createMockDeps(overrides: Partial<AppDependencies> = {}): AppDependencies {
  const env: ApiServerEnv = {
    NODE_ENV: 'test',
    PORT: 4000,
    DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
    NEO4J_URI: 'bolt://localhost:7687',
    NEO4J_USER: 'neo4j',
    NEO4J_PASSWORD: 'test',
    REDIS_URL: 'redis://localhost:6379/0',
    REDIS_CACHE_URL: 'redis://localhost:6379/1',
    INTERNAL_ALLOWED_CIDRS: ['127.0.0.1/32', '10.0.0.0/8'],
    CORS_ORIGINS: ['http://localhost:5173'],
    JWT_ACCESS_SECRET: 'test_access_secret_32_characters_min',
    JWT_REFRESH_SECRET: 'test_refresh_secret_32_characters_min',
    JWT_ACCESS_TTL_SECONDS: 900,
    JWT_REFRESH_TTL_SECONDS: 604800,
    MEMORY_UPLOAD_DIR: './uploads/memory',
    MEMORY_MAX_UPLOAD_BYTES: 50 * 1024 * 1024,
    AI_AGENT_SERVICE_URL: 'http://localhost:8000',
    KNOWLEDGE_QUERY_SYNC_TIMEOUT_MS: 10_000,
    RISK_DETECTION_INTERVAL_MS: 3_600_000,
    RISK_REESCALATION_INTERVAL_MS: 86_400_000,
    PORTFOLIO_CACHE_TTL_SECONDS: 60,
    PORTFOLIO_RISK_THRESHOLD_RATIO: 0.7,
    RESOURCE_OVERCOMMITMENT_THRESHOLD: 12,
    INTEGRATION_WORKER_PUBLIC_URL: 'http://localhost:4100',
    ...overrides.env,
  };

  const postgres = {
    query: async () => ({ rows: [{ '?column?': 1 }] }),
    end: async () => undefined,
  } as unknown as pg.Pool;

  const neo4j = {
    verifyConnectivity: async () => undefined,
    close: async () => undefined,
  } as unknown as Driver;

  const redisClient = {
    ping: async () => 'PONG',
    quit: async () => 'OK',
    set: async () => 'OK',
    get: async () => null,
    setex: async () => 'OK',
    del: async () => 1,
    publish: async () => 1,
    psubscribe: async () => undefined,
    punsubscribe: async () => undefined,
    on: () => redisClient,
    off: () => redisClient,
  } as unknown as Redis;

  return {
    env,
    postgres,
    neo4j,
    redis: { queue: redisClient, cache: redisClient, subscriber: redisClient },
    ...overrides,
  };
}
