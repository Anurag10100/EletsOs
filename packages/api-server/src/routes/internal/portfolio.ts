import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { getBriefingContext } from '../../portfolio/briefingContextService.js';
import { getRecommendationContext } from '../../portfolio/recommendationContextService.js';
import type { AppDependencies } from '../../types/deps.js';

export function createInternalPortfolioRouter(deps: AppDependencies): Router {
  const router = Router();

  router.get(
    '/briefing-context',
    asyncHandler(async (_req: Request, res: Response) => {
      const context = await getBriefingContext(deps.postgres, deps.redis.cache);
      res.json({ context });
    })
  );

  router.get(
    '/recommendation-context',
    asyncHandler(async (_req: Request, res: Response) => {
      const context = await getRecommendationContext(deps.postgres);
      res.json({ context });
    })
  );

  return router;
}
