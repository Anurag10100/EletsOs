import { Router, type Request, type Response } from 'express';
import type { AppDependencies } from '../../../types/deps.js';
import { createAuthRouter } from './auth.js';
import { createGraphRouter } from './graph.js';
import { createIntegrationsRouter } from './integrations.js';
import { createMemoryRouter } from './memory.js';
import { createNotificationsRouter } from './notifications.js';
import { createEventsRouter } from './events.js';
import { createDealsRouter } from './deals.js';
import { createAccountsRouter } from './accounts.js';
import { createRevenueRouter } from './revenue.js';
import { createOpportunitiesRouter } from './opportunities.js';
import { createPortfolioRouter } from './portfolio.js';
import { createBriefingsRouter } from './briefings.js';
import { createRecommendationsRouter } from './recommendations.js';

/** Versioned public API. Domain modules mount here in feature work orders. */
export function createApiV1Router(deps: AppDependencies): Router {
  const router = Router();

  router.get('/status', (_req: Request, res: Response) => {
    res.json({ status: 'ok', apiVersion: 'v1' });
  });

  router.use('/auth', createAuthRouter(deps));
  router.use('/graph', createGraphRouter(deps));
  router.use('/integrations', createIntegrationsRouter(deps));
  router.use('/memory', createMemoryRouter(deps));
  router.use('/notifications', createNotificationsRouter(deps));
  router.use('/opportunities', createOpportunitiesRouter(deps));
  router.use('/events', createEventsRouter(deps));
  router.use('/deals', createDealsRouter(deps));
  router.use('/accounts', createAccountsRouter(deps));
  router.use('/revenue', createRevenueRouter(deps));
  router.use('/portfolio', createPortfolioRouter(deps));
  router.use('/briefings', createBriefingsRouter(deps));
  router.use('/recommendations', createRecommendationsRouter(deps));

  return router;
}
