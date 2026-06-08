import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import { getRevenueForecastView } from '../../../revenue/forecastService.js';
import type { AppDependencies } from '../../../types/deps.js';

export function createRevenueRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);

  router.use(requireAuth);

  router.get(
    '/forecast',
    asyncHandler(async (_req: Request, res: Response) => {
      const forecast = await getRevenueForecastView(deps.postgres, {
        neo4j: deps.neo4j,
        redisCache: deps.redis.cache,
      });
      res.json({ forecast });
    })
  );

  return router;
}
