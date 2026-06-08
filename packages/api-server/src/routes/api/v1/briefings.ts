import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../errors/AppError.js';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import { requireRole } from '../../../middleware/requireRole.js';
import { dispatchGenerateExecutiveBriefing } from '../../../portfolio/briefingDispatchService.js';
import { getBriefingById, listBriefings } from '../../../portfolio/briefingRepository.js';
import type { AppDependencies } from '../../../types/deps.js';

export function createBriefingsRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);
  const leadershipOnly = requireRole('admin', 'manager');

  router.use(requireAuth, leadershipOnly);

  router.get(
    '/',
    asyncHandler(async (_req: Request, res: Response) => {
      const briefings = await listBriefings(deps.postgres);
      res.json({ briefings });
    })
  );

  router.post(
    '/generate',
    asyncHandler(async (req: Request, res: Response) => {
      try {
        const job = await dispatchGenerateExecutiveBriefing(deps.env.AI_AGENT_SERVICE_URL, {
          userId: req.auth!.userId,
          briefingType: 'on_demand',
        });
        res.status(202).json({ jobId: job.jobId });
      } catch (error) {
        throw new AppError(
          502,
          'BRIEFING_DISPATCH_FAILED',
          error instanceof Error ? error.message : 'Failed to dispatch briefing generation'
        );
      }
    })
  );

  router.get(
    '/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const briefing = await getBriefingById(deps.postgres, req.params.id!);
      if (!briefing) {
        throw new AppError(404, 'NOT_FOUND', 'Briefing not found');
      }
      res.json({ briefing });
    })
  );

  return router;
}
