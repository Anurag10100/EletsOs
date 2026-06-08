import { Router, type Request, type Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { ingestOpportunity } from '../../opportunities/opportunityService.js';
import type { AppDependencies } from '../../types/deps.js';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Internal endpoint for WO-17 opportunity ingestion and integration tests. */
export function createInternalOpportunityEventsRouter(deps: AppDependencies): Router {
  const router = Router();

  router.post(
    '/opportunities',
    asyncHandler(async (req: Request, res: Response) => {
      const body = req.body;
      if (!isObject(body) || typeof body.title !== 'string' || !body.title.trim()) {
        throw new AppError(400, 'INVALID_BODY', 'title is required');
      }

      const signalIds = Array.isArray(body.signalIds)
        ? body.signalIds.filter((value): value is string => typeof value === 'string')
        : undefined;

      const opportunity = await ingestOpportunity(deps.postgres, deps.redis.cache, {
        title: body.title.trim(),
        vertical: typeof body.vertical === 'string' ? body.vertical : null,
        summary: typeof body.summary === 'string' ? body.summary : null,
        confidence: typeof body.confidence === 'number' ? body.confidence : null,
        recommendedAction:
          typeof body.recommendedAction === 'string' ? body.recommendedAction : null,
        signalIds,
      });

      res.status(201).json({ opportunity });
    })
  );

  return router;
}
