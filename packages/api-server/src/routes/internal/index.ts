import { Router, type Request, type Response } from 'express';
import type { AppDependencies } from '../../types/deps.js';
import { createInternalNotificationsRouter } from './notifications.js';
import { createInternalAgentResultsRouter } from './agentResults.js';
import { createInternalKnowledgeQueryResultsRouter } from './knowledgeQueryResults.js';
import { createInternalOpportunityEventsRouter } from './opportunityEvents.js';
import { createInternalRevenueRouter } from './revenue.js';
import { createInternalApmRouter } from './apm.js';
import { createInternalPortfolioRouter } from './portfolio.js';

/**
 * Internal-only routes for AI Agent callbacks and Integration Worker payloads.
 * Auth between services is added in later work orders.
 */
export function createInternalRouter(deps: AppDependencies): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', namespace: 'internal' });
  });

  router.use(createInternalNotificationsRouter(deps));
  router.use(createInternalAgentResultsRouter(deps));
  router.use(createInternalKnowledgeQueryResultsRouter(deps));
  router.use(createInternalOpportunityEventsRouter(deps));
  router.use('/revenue', createInternalRevenueRouter(deps));
  router.use('/apm', createInternalApmRouter(deps));
  router.use('/portfolio', createInternalPortfolioRouter(deps));

  return router;
}
