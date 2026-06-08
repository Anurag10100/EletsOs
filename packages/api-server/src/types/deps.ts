import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import type { RedisClients } from '../infra/redis.js';
import type { ApiServerEnv } from '../config/env.js';

export interface AppDependencies {
  env: ApiServerEnv;
  postgres: pg.Pool;
  neo4j: Driver;
  redis: RedisClients;
}

export interface HealthCheckResult {
  status: 'ok' | 'degraded';
  service: 'api-server';
  checks: {
    postgres: 'ok' | 'error';
    neo4j: 'ok' | 'error';
    redis: 'ok' | 'error';
  };
}
