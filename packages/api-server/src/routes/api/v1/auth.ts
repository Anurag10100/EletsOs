import { Router, type Request, type Response } from 'express';
import {
  getCurrentUser,
  login,
  logout,
  readRefreshTokenId,
  refreshAccessToken,
} from '../../../auth/authService.js';
import { clearRefreshCookieOptions, refreshCookieOptions, REFRESH_COOKIE_NAME } from '../../../auth/cookies.js';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import type { AppDependencies } from '../../../types/deps.js';

export function createAuthRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);
  const secureCookies = deps.env.NODE_ENV === 'production';

  router.post(
    '/login',
    asyncHandler(async (req: Request, res: Response) => {
      const email = req.body?.email;
      const password = req.body?.password;
      if (typeof email !== 'string' || typeof password !== 'string') {
        res.status(400).json({
          error: { code: 'INVALID_BODY', message: 'email and password are required' },
        });
        return;
      }

      const result = await login(deps, email, password, req);
      res.cookie(
        REFRESH_COOKIE_NAME,
        result.refreshTokenId,
        refreshCookieOptions(deps.env.JWT_REFRESH_TTL_SECONDS, secureCookies)
      );
      res.json({ user: result.user, accessToken: result.accessToken });
    })
  );

  router.post(
    '/refresh',
    asyncHandler(async (req: Request, res: Response) => {
      const refreshTokenId = readRefreshTokenId(req);
      const result = await refreshAccessToken(deps, refreshTokenId ?? '');
      res.json({ user: result.user, accessToken: result.accessToken });
    })
  );

  router.post(
    '/logout',
    asyncHandler(async (req: Request, res: Response) => {
      const refreshTokenId = readRefreshTokenId(req);
      if (refreshTokenId) {
        await logout(deps, refreshTokenId);
      }
      res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions(secureCookies));
      res.status(204).send();
    })
  );

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req: Request, res: Response) => {
      const user = await getCurrentUser(deps, req.auth!);
      res.json({ user });
    })
  );

  return router;
}
