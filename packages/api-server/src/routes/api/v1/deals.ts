import { Router, type Request, type Response } from 'express';
import { createRedisConnectionOptions } from '../../../integrations/graphIngestionConsumer.js';
import { AppError } from '../../../errors/AppError.js';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import {
  createDealForUser,
  getPipeline,
  resolveConflictForDeal,
  updateDealForUser,
} from '../../../deals/dealService.js';
import {
  getDealById,
  listOpenConflictsForDeal,
} from '../../../deals/dealRepository.js';
import { ACTIVE_PIPELINE_STAGES, isDealStage, type DealStage } from '../../../deals/types.js';
import type { AppDependencies } from '../../../types/deps.js';

const DEFAULT_STALE_DAYS = 14;

function forecastContext(deps: AppDependencies) {
  return { neo4j: deps.neo4j, redisCache: deps.redis.cache };
}

export function createDealsRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);
  const connectionOptions = createRedisConnectionOptions(deps.env.REDIS_URL);

  router.use(requireAuth);

  router.get(
    '/pipeline',
    asyncHandler(async (req: Request, res: Response) => {
      const stage = typeof req.query.stage === 'string' ? req.query.stage : undefined;
      if (stage && !isDealStage(stage)) {
        throw new AppError(400, 'INVALID_STAGE', 'Unknown deal stage');
      }

      const amountMin =
        typeof req.query.amountMin === 'string' ? Number(req.query.amountMin) : undefined;
      const amountMax =
        typeof req.query.amountMax === 'string' ? Number(req.query.amountMax) : undefined;

      const deals = await getPipeline(
        deps.postgres,
        {
          eventId: typeof req.query.eventId === 'string' ? req.query.eventId : undefined,
          ownerId: typeof req.query.ownerId === 'string' ? req.query.ownerId : undefined,
          stage: stage as DealStage | undefined,
          amountMin: Number.isFinite(amountMin) ? amountMin : undefined,
          amountMax: Number.isFinite(amountMax) ? amountMax : undefined,
          includeClosed: req.query.includeClosed === 'true',
        },
        DEFAULT_STALE_DAYS
      );

      res.json({
        stages: ACTIVE_PIPELINE_STAGES,
        deals,
        staleDays: DEFAULT_STALE_DAYS,
      });
    })
  );

  router.get(
    '/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const deal = await getDealById(deps.postgres, req.params.id!, DEFAULT_STALE_DAYS);
      if (!deal) {
        throw new AppError(404, 'NOT_FOUND', 'Deal not found');
      }
      const conflicts = await listOpenConflictsForDeal(deps.postgres, deal.id);
      res.json({ deal, conflicts });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req: Request, res: Response) => {
      const { name, eventId, organizationId, stage, amount, ownerId, idempotencyKey } = req.body ?? {};
      if (
        typeof name !== 'string' ||
        !name.trim() ||
        typeof eventId !== 'string' ||
        typeof organizationId !== 'string' ||
        typeof stage !== 'string' ||
        !isDealStage(stage)
      ) {
        throw new AppError(
          400,
          'INVALID_BODY',
          'name, eventId, organizationId, and stage are required'
        );
      }

      const deal = await createDealForUser(
        deps.postgres,
        connectionOptions,
        {
          name: name.trim(),
          eventId,
          organizationId,
          stage,
          amount: typeof amount === 'number' ? amount : null,
          ownerId: typeof ownerId === 'string' ? ownerId : req.auth!.userId,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
        },
        req.auth!.userId,
        forecastContext(deps)
      );
      res.status(201).json({ deal });
    })
  );

  router.put(
    '/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const body = req.body ?? {};
      const patch: {
        name?: string;
        stage?: DealStage;
        amount?: number | null;
        ownerId?: string;
        eventId?: string;
        organizationId?: string;
      } = {};

      if (typeof body.name === 'string') {
        patch.name = body.name;
      }
      if (typeof body.stage === 'string') {
        if (!isDealStage(body.stage)) {
          throw new AppError(400, 'INVALID_STAGE', 'Unknown deal stage');
        }
        patch.stage = body.stage;
      }
      if (body.amount === null || typeof body.amount === 'number') {
        patch.amount = body.amount;
      }
      if (typeof body.ownerId === 'string') {
        patch.ownerId = body.ownerId;
      }
      if (typeof body.eventId === 'string') {
        patch.eventId = body.eventId;
      }
      if (typeof body.organizationId === 'string') {
        patch.organizationId = body.organizationId;
      }

      const deal = await updateDealForUser(
        deps.postgres,
        connectionOptions,
        req.params.id!,
        patch,
        req.auth!.userId,
        forecastContext(deps)
      );
      if (!deal) {
        throw new AppError(404, 'NOT_FOUND', 'Deal not found');
      }
      res.json({ deal });
    })
  );

  router.patch(
    '/:id/stage',
    asyncHandler(async (req: Request, res: Response) => {
      const stage = req.body?.stage;
      if (typeof stage !== 'string' || !isDealStage(stage)) {
        throw new AppError(400, 'INVALID_STAGE', 'stage is required');
      }

      const deal = await updateDealForUser(
        deps.postgres,
        connectionOptions,
        req.params.id!,
        { stage },
        req.auth!.userId,
        forecastContext(deps)
      );
      if (!deal) {
        throw new AppError(404, 'NOT_FOUND', 'Deal not found');
      }
      res.json({ deal });
    })
  );

  router.post(
    '/:id/conflicts/:conflictId/resolve',
    asyncHandler(async (req: Request, res: Response) => {
      const choice = req.body?.choice;
      if (choice !== 'local' && choice !== 'remote') {
        throw new AppError(400, 'INVALID_BODY', 'choice must be local or remote');
      }

      const outcome = await resolveConflictForDeal(
        deps.postgres,
        connectionOptions,
        req.params.id!,
        req.params.conflictId!,
        choice,
        req.auth!.userId,
        forecastContext(deps)
      );
      if (!outcome) {
        throw new AppError(404, 'NOT_FOUND', 'Conflict not found');
      }
      res.json(outcome);
    })
  );

  return router;
}
