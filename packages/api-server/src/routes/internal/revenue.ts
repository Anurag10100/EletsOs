import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { listSponsorScoringTargets } from '../../revenue/sponsorScoringContextService.js';
import type { AppDependencies } from '../../types/deps.js';

export function createInternalRevenueRouter(deps: AppDependencies): Router {
  const router = Router();

  router.get(
    '/sponsor-scoring-targets',
    asyncHandler(async (_req: Request, res: Response) => {
      const organizations = await listSponsorScoringTargets(deps.neo4j, deps.postgres);
      res.json({ organizations });
    })
  );

  return router;
}
