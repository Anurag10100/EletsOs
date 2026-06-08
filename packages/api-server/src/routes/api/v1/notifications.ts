import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import {
  getNotificationsForUser,
  markNotificationAsRead,
} from '../../../notifications/notificationService.js';
import type { AppDependencies } from '../../../types/deps.js';

export function createNotificationsRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);

  router.get(
    '/',
    requireAuth,
    asyncHandler(async (req: Request, res: Response) => {
      const result = await getNotificationsForUser(deps.postgres, req.auth!.userId);
      res.json(result);
    })
  );

  router.post(
    '/:id/read',
    requireAuth,
    asyncHandler(async (req: Request, res: Response) => {
      const notification = await markNotificationAsRead(
        deps.postgres,
        req.auth!.userId,
        req.params.id!
      );
      if (!notification) {
        res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Notification not found' },
        });
        return;
      }
      res.json({ notification });
    })
  );

  return router;
}
