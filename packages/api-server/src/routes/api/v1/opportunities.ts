import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../errors/AppError.js';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import { requireRole } from '../../../middleware/requireRole.js';
import {
  actOnOpportunity,
  dismissOpportunityForUser,
} from '../../../opportunities/opportunityService.js';
import {
  getOpportunityById,
  listOpportunities,
} from '../../../opportunities/opportunityRepository.js';
import { listSignalSources, updateSignalSource } from '../../../opportunities/signalSourceRepository.js';
import { isOpportunitySortBy, isOpportunityStatus } from '../../../opportunities/types.js';
import type { AppDependencies } from '../../../types/deps.js';

function parseListFilters(req: Request) {
  const statusRaw = typeof req.query.status === 'string' ? req.query.status : 'active';
  const sortRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'recent';
  const confidenceMinRaw =
    typeof req.query.confidenceMin === 'string' ? Number(req.query.confidenceMin) : undefined;
  const confidenceMaxRaw =
    typeof req.query.confidenceMax === 'string' ? Number(req.query.confidenceMax) : undefined;
  const pageRaw = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
  const pageSizeRaw = typeof req.query.pageSize === 'string' ? Number(req.query.pageSize) : undefined;

  return {
    status:
      statusRaw === 'all' || isOpportunityStatus(statusRaw) ? (statusRaw as 'all' | import('../../../opportunities/types.js').OpportunityStatus) : 'active',
    vertical: typeof req.query.vertical === 'string' ? req.query.vertical : undefined,
    confidenceMin: Number.isFinite(confidenceMinRaw) ? confidenceMinRaw : undefined,
    confidenceMax: Number.isFinite(confidenceMaxRaw) ? confidenceMaxRaw : undefined,
    dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
    dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
    sortBy: isOpportunitySortBy(sortRaw) ? sortRaw : ('recent' as const),
    page: pageRaw,
    pageSize: pageSizeRaw,
  };
}

export function createOpportunitiesRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);

  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req: Request, res: Response) => {
      const result = await listOpportunities(deps.postgres, parseListFilters(req));
      res.json(result);
    })
  );

  router.get(
    '/signal-sources',
    requireRole('admin'),
    asyncHandler(async (_req: Request, res: Response) => {
      const sources = await listSignalSources(deps.postgres);
      res.json({ sources });
    })
  );

  router.patch(
    '/signal-sources/:id',
    requireRole('admin'),
    asyncHandler(async (req: Request, res: Response) => {
      const enabled = req.body?.enabled;
      if (typeof enabled !== 'boolean') {
        throw new AppError(400, 'INVALID_BODY', 'enabled boolean is required');
      }

      const source = await updateSignalSource(deps.postgres, req.params.id!, { enabled });
      if (!source) {
        throw new AppError(404, 'NOT_FOUND', 'Signal source not found');
      }
      res.json({ source });
    })
  );

  router.get(
    '/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const opportunity = await getOpportunityById(deps.postgres, req.params.id!);
      if (!opportunity) {
        throw new AppError(404, 'NOT_FOUND', 'Opportunity not found');
      }
      res.json({ opportunity });
    })
  );

  router.post(
    '/:id/act',
    asyncHandler(async (req: Request, res: Response) => {
      const result = await actOnOpportunity(
        deps.postgres,
        req.params.id!,
        req.auth!.userId,
        deps.env.AI_AGENT_SERVICE_URL
      );
      if (!result) {
        throw new AppError(400, 'INVALID_STATE', 'Only active opportunities can be acted on');
      }
      res.json(result);
    })
  );

  router.post(
    '/:id/dismiss',
    asyncHandler(async (req: Request, res: Response) => {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : null;
      const opportunity = await dismissOpportunityForUser(
        deps.postgres,
        req.params.id!,
        req.auth!.userId,
        reason || null
      );
      if (!opportunity) {
        throw new AppError(400, 'INVALID_STATE', 'Opportunity cannot be dismissed in its current state');
      }
      res.json({ opportunity });
    })
  );

  return router;
}
