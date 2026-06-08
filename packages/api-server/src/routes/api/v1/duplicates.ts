import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../errors/AppError.js';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import { requireRole } from '../../../middleware/requireRole.js';
import {
  getDuplicateCandidateById,
  listPendingDuplicateCandidates,
  markDuplicateCandidateDismissed,
} from '../../../graph/duplicateRepository.js';
import { getGraphNodeById } from '../../../graph/nodeRepository.js';
import { mergeDuplicateNodes, type FieldSource } from '../../../graph/mergeService.js';
import type { AppDependencies } from '../../../types/deps.js';

const managerOrAdmin = requireRole('admin', 'manager');

export function createDuplicatesRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);

  router.use(requireAuth);
  router.use(managerOrAdmin);

  router.get(
    '/',
    asyncHandler(async (_req: Request, res: Response) => {
      const candidates = await listPendingDuplicateCandidates(deps.postgres);
      res.json({ candidates });
    })
  );

  router.get(
    '/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const candidate = await getDuplicateCandidateById(deps.postgres, req.params.id!);
      if (!candidate || candidate.status !== 'pending') {
        throw new AppError(404, 'NOT_FOUND', 'Duplicate candidate not found');
      }

      const [nodeA, nodeB] = await Promise.all([
        getGraphNodeById(deps.neo4j, candidate.nodeIdA),
        getGraphNodeById(deps.neo4j, candidate.nodeIdB),
      ]);

      if (!nodeA || !nodeB) {
        throw new AppError(404, 'NOT_FOUND', 'One or both graph nodes no longer exist');
      }

      res.json({
        candidate,
        comparison: { nodeA, nodeB },
      });
    })
  );

  router.post(
    '/:id/merge',
    asyncHandler(async (req: Request, res: Response) => {
      const candidate = await getDuplicateCandidateById(deps.postgres, req.params.id!);
      if (!candidate || candidate.status !== 'pending') {
        throw new AppError(404, 'NOT_FOUND', 'Duplicate candidate not found');
      }

      const survivingNodeId = req.body?.survivingNodeId;
      const fieldSources = req.body?.fieldSources as Record<string, FieldSource> | undefined;
      if (typeof survivingNodeId !== 'string' || !fieldSources) {
        throw new AppError(400, 'INVALID_BODY', 'survivingNodeId and fieldSources are required');
      }

      const mergedId = await mergeDuplicateNodes(deps.neo4j, deps.postgres, {
        candidateId: candidate.id,
        entityType: candidate.entityType,
        nodeIdA: candidate.nodeIdA,
        nodeIdB: candidate.nodeIdB,
        survivingNodeId,
        fieldSources,
        performedBy: req.auth!.userId,
      });

      const node = await getGraphNodeById(deps.neo4j, mergedId);
      res.json({ survivingNodeId: mergedId, node });
    })
  );

  router.post(
    '/:id/dismiss',
    asyncHandler(async (req: Request, res: Response) => {
      const candidate = await getDuplicateCandidateById(deps.postgres, req.params.id!);
      if (!candidate || candidate.status !== 'pending') {
        throw new AppError(404, 'NOT_FOUND', 'Duplicate candidate not found');
      }
      await markDuplicateCandidateDismissed(deps.postgres, candidate.id);
      res.json({ dismissed: true });
    })
  );

  return router;
}
