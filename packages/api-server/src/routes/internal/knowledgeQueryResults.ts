import { Router, type Request, type Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import {
  applyKnowledgeQueryResult,
  type KnowledgeQueryJobResult,
} from '../../memory/knowledgeQueryResultService.js';
import type { AppDependencies } from '../../types/deps.js';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseCitations(raw: unknown): KnowledgeQueryJobResult['citations'] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .filter((entry): entry is Record<string, unknown> => isObject(entry))
    .filter((entry) => typeof entry.memoryItemId === 'string' && typeof entry.title === 'string')
    .map((entry) => ({
      memoryItemId: entry.memoryItemId as string,
      title: entry.title as string,
      score: typeof entry.score === 'number' ? entry.score : 0,
    }));
}

function parseKnowledgeQueryResult(body: unknown): KnowledgeQueryJobResult | null {
  if (
    !isObject(body) ||
    body.resultType !== 'KnowledgeQueryResult' ||
    typeof body.userId !== 'string' ||
    typeof body.sessionId !== 'string'
  ) {
    return null;
  }

  return {
    resultType: 'KnowledgeQueryResult',
    jobId: typeof body.jobId === 'string' ? body.jobId : 'unknown',
    userId: body.userId,
    sessionId: body.sessionId,
    status: body.status === 'failed' ? 'failed' : 'ready',
    answer: typeof body.answer === 'string' ? body.answer : '',
    citations: parseCitations(body.citations),
    empty: body.empty === true,
    ambiguous: body.ambiguous === true,
    model: typeof body.model === 'string' ? body.model : undefined,
    provider: typeof body.provider === 'string' ? body.provider : undefined,
    error: typeof body.error === 'string' ? body.error : undefined,
  };
}

/** Internal callback endpoint for async knowledge query results. */
export function createInternalKnowledgeQueryResultsRouter(deps: AppDependencies): Router {
  const router = Router();

  router.post(
    '/knowledge-query-results',
    asyncHandler(async (req: Request, res: Response) => {
      const result = parseKnowledgeQueryResult(req.body);
      if (!result) {
        throw new AppError(400, 'INVALID_BODY', 'Unrecognized knowledge query result payload');
      }

      await applyKnowledgeQueryResult(deps.postgres, deps.redis.cache, result);
      res.status(200).json({ accepted: true, jobId: result.jobId, sessionId: result.sessionId });
    })
  );

  return router;
}
