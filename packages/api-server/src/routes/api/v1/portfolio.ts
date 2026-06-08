import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { getPortfolioDashboard } from '../../../portfolio/portfolioService.js';
import {
  getResourceAllocation,
  listAssignedTasksForUser,
} from '../../../portfolio/resourceAllocationService.js';
import type { AppDependencies } from '../../../types/deps.js';

export function createPortfolioRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);
  const leadershipOnly = requireRole('admin', 'manager');

  router.use(requireAuth, leadershipOnly);

  router.get(
    '/dashboard',
    asyncHandler(async (_req: Request, res: Response) => {
      const dashboard = await getPortfolioDashboard(deps.postgres, deps.redis.cache, {
        cacheTtlSeconds: deps.env.PORTFOLIO_CACHE_TTL_SECONDS,
        riskThresholdRatio: deps.env.PORTFOLIO_RISK_THRESHOLD_RATIO,
      });
      res.json({ dashboard });
    })
  );

  router.get(
    '/resources',
    asyncHandler(async (_req: Request, res: Response) => {
      const resources = await getResourceAllocation(deps.postgres, deps.redis.cache, {
        cacheTtlSeconds: deps.env.PORTFOLIO_CACHE_TTL_SECONDS,
        overCommitmentThreshold: deps.env.RESOURCE_OVERCOMMITMENT_THRESHOLD,
      });
      res.json({ resources });
    })
  );

  router.get(
    '/resources/:userId/tasks',
    asyncHandler(async (req: Request, res: Response) => {
      const tasks = await listAssignedTasksForUser(deps.postgres, req.params.userId!);
      res.json({ tasks });
    })
  );

  return router;
}
