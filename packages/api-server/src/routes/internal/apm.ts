import { Router, type Request, type Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { getStatusReportContext } from '../../apm/statusReportContextService.js';
import type { AppDependencies } from '../../types/deps.js';

export function createInternalApmRouter(deps: AppDependencies): Router {
  const router = Router();

  router.get(
    '/events/:eventId/status-report-context',
    asyncHandler(async (req: Request, res: Response) => {
      const context = await getStatusReportContext(deps.postgres, req.params.eventId!);
      if (!context) {
        throw new AppError(404, 'NOT_FOUND', 'Event not found');
      }
      res.json({ context });
    })
  );

  return router;
}
