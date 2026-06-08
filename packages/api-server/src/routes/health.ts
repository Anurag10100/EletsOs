import { Router, type Request, type Response } from 'express';
import type { AppDependencies, HealthCheckResult } from '../types/deps.js';
import { checkNeo4j } from '../infra/neo4j.js';
import { checkPostgres } from '../infra/postgres.js';
import { checkRedis } from '../infra/redis.js';

export function createHealthRouter(deps: AppDependencies): Router {
  const router = Router();

  router.get('/health', async (_req: Request, res: Response) => {
    const [postgresOk, neo4jOk, redisOk] = await Promise.all([
      checkPostgres(deps.postgres),
      checkNeo4j(deps.neo4j),
      checkRedis(deps.redis),
    ]);

    const checks = {
      postgres: postgresOk ? ('ok' as const) : ('error' as const),
      neo4j: neo4jOk ? ('ok' as const) : ('error' as const),
      redis: redisOk ? ('ok' as const) : ('error' as const),
    };

    const allOk = postgresOk && neo4jOk && redisOk;
    const body: HealthCheckResult = {
      status: allOk ? 'ok' : 'degraded',
      service: 'api-server',
      checks,
    };

    res.status(allOk ? 200 : 503).json(body);
  });

  return router;
}
