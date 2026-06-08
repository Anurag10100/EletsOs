import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { publishNotification } from '../../notifications/notificationService.js';
import type { AppDependencies } from '../../types/deps.js';

export function createInternalNotificationsRouter(deps: AppDependencies): Router {
  const router = Router();

  router.post(
    '/notifications',
    asyncHandler(async (req: Request, res: Response) => {
      const userId = req.body?.userId;
      const type = req.body?.type;
      const payload = req.body?.payload;

      if (typeof userId !== 'string' || typeof type !== 'string') {
        res.status(400).json({
          error: { code: 'INVALID_BODY', message: 'userId and type are required' },
        });
        return;
      }

      const notification = await publishNotification(deps.postgres, deps.redis.cache, {
        userId,
        type,
        payload: typeof payload === 'object' && payload !== null ? payload : {},
      });

      res.status(201).json({ notification });
    })
  );

  return router;
}
