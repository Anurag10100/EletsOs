import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../errors/AppError.js';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { listActiveRecommendations } from '../../../portfolio/recommendationRepository.js';
import {
  actOnRecommendation,
  dismissRecommendationForUser,
} from '../../../portfolio/recommendationService.js';
import type { AppDependencies } from '../../../types/deps.js';

export function createRecommendationsRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);
  const leadershipOnly = requireRole('admin', 'manager');

  router.use(requireAuth, leadershipOnly);

  router.get(
    '/',
    asyncHandler(async (_req: Request, res: Response) => {
      const recommendations = await listActiveRecommendations(deps.postgres);
      res.json({ recommendations });
    })
  );

  router.post(
    '/:id/dismiss',
    asyncHandler(async (req: Request, res: Response) => {
      const recommendation = await dismissRecommendationForUser(
        deps.postgres,
        req.params.id!,
        req.auth!.userId
      );
      if (!recommendation) {
        throw new AppError(404, 'NOT_FOUND', 'Active recommendation not found');
      }
      res.json({ recommendation });
    })
  );

  router.post(
    '/:id/act',
    asyncHandler(async (req: Request, res: Response) => {
      const outcome = await actOnRecommendation(
        deps.postgres,
        req.params.id!,
        req.auth!.userId,
        deps.env.AI_AGENT_SERVICE_URL
      );
      if (!outcome) {
        throw new AppError(404, 'NOT_FOUND', 'Active recommendation not found');
      }
      res.json(outcome);
    })
  );

  return router;
}
