import cors from 'cors';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import type { AppDependencies } from './types/deps.js';
import { createRequestLogger } from './middleware/requestLogger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createInternalOnlyMiddleware } from './middleware/internalOnly.js';
import { createHealthRouter } from './routes/health.js';
import { createApiV1Router } from './routes/api/v1/index.js';
import { createInternalRouter } from './routes/internal/index.js';

/**
 * Builds the Express application with middleware, infra-backed health checks,
 * versioned API routing, and internal-only namespace.
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();

  app.set('trust proxy', true);
  app.disable('x-powered-by');

  app.use(
    cors({
      origin: deps.env.CORS_ORIGINS,
      credentials: true,
    })
  );
  app.use(createRequestLogger(deps.env));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use(createHealthRouter(deps));
  app.use('/api/v1', createApiV1Router(deps));
  app.use('/internal', createInternalOnlyMiddleware(deps.env.INTERNAL_ALLOWED_CIDRS), createInternalRouter(deps));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
