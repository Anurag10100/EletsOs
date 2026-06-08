import type { RequestHandler } from 'express';
import { AppError } from '../errors/AppError.js';
import { verifyAccessToken } from '../auth/jwt.js';
import type { AppDependencies } from '../types/deps.js';

export function createRequireAuth(deps: AppDependencies): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    const token = header.slice('Bearer '.length);
    try {
      req.auth = verifyAccessToken(token, deps.env.JWT_ACCESS_SECRET);
      next();
    } catch {
      next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired access token'));
    }
  };
}
