import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../errors/AppError.js';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import { getAccountIntelligence } from '../../../revenue/accountIntelligenceService.js';
import type { AppDependencies } from '../../../types/deps.js';

export function createAccountsRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);

  router.use(requireAuth);

  router.get(
    '/:orgId/intelligence',
    asyncHandler(async (req: Request, res: Response) => {
      const intelligence = await getAccountIntelligence(
        deps.neo4j,
        deps.postgres,
        req.params.orgId!
      );
      if (!intelligence) {
        throw new AppError(404, 'NOT_FOUND', 'Organization not found');
      }
      res.json({ intelligence });
    })
  );

  return router;
}
