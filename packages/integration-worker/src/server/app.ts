import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import type { SyncTriggerProcessorDeps } from '../workers/syncTriggerWorker.js';
import { createOAuthRouter } from './routes/oauth.js';
import { createWebhooksRouter } from './routes/webhooks.js';
import { createZohoRouter } from './routes/zoho.js';
import { createWhatsappRouter } from './routes/whatsapp.js';

export interface WebhookServerDeps extends SyncTriggerProcessorDeps {
  env: IntegrationWorkerEnv;
  tokenRepository: OAuthTokenRepository;
}

function parseWebhookJson(req: Request, _res: Response, next: NextFunction): void {
  if (Buffer.isBuffer(req.body)) {
    try {
      req.body = JSON.parse(req.body.toString('utf8'));
    } catch {
      req.body = {};
    }
  }
  next();
}

export function createWebhookServer(deps: WebhookServerDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'integration-worker' });
  });

  app.use('/oauth', createOAuthRouter(deps.env, deps.tokenRepository));
  app.use('/zoho', createZohoRouter(deps.env, deps.pool, deps.tokenRepository));
  app.use('/whatsapp', createWhatsappRouter(deps.env, deps.pool, deps.tokenRepository));
  app.use(
    '/webhooks',
    express.raw({ type: 'application/json', limit: '2mb' }),
    parseWebhookJson,
    createWebhooksRouter(deps)
  );

  return app;
}
