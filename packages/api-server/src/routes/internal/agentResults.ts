import { Router, type Request, type Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import {
  applyEventDraftAgentResult,
  parseEventDraftAgentResult,
} from '../../events/eventDraftAgentResultService.js';
import {
  applyOpportunityAgentResult,
  parseOpportunityAgentResult,
} from '../../opportunities/opportunityAgentResultService.js';
import type { AppDependencies } from '../../types/deps.js';
import {
  applyAgentJobResult,
  type AgentJobResult,
  type ProcessMemoryItemResult,
  type TranscriptionResult,
} from '../../memory/memoryAgentResultService.js';
import {
  applySponsorScoreAgentResult,
  parseSponsorScoreAgentResult,
} from '../../revenue/sponsorScoreAgentResultService.js';
import {
  applyStatusReportAgentResult,
  parseStatusReportAgentResult,
} from '../../apm/statusReportAgentResultService.js';
import {
  applyBriefingAgentResult,
  parseBriefingAgentResult,
} from '../../portfolio/briefingAgentResultService.js';
import {
  applyRecommendationAgentResult,
  parseRecommendationAgentResult,
} from '../../portfolio/recommendationAgentResultService.js';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseEmbeddings(raw: unknown): ProcessMemoryItemResult['embeddings'] {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  return raw
    .filter((entry): entry is Record<string, unknown> => isObject(entry))
    .filter((entry) => typeof entry.chunkIndex === 'number' && Array.isArray(entry.embedding))
    .map((entry) => ({
      chunkIndex: entry.chunkIndex as number,
      embedding: (entry.embedding as unknown[]).filter((value): value is number => typeof value === 'number'),
    }));
}

function parseMemoryAgentJobResult(body: unknown): AgentJobResult | null {
  if (!isObject(body) || typeof body.resultType !== 'string' || typeof body.memoryItemId !== 'string') {
    return null;
  }

  const base = {
    jobId: typeof body.jobId === 'string' ? body.jobId : 'unknown',
    memoryItemId: body.memoryItemId,
    userId: typeof body.userId === 'string' ? body.userId : null,
    status: body.status === 'failed' ? ('failed' as const) : ('ready' as const),
    error: typeof body.error === 'string' ? body.error : undefined,
    embeddings: parseEmbeddings(body.embeddings),
  };

  if (body.resultType === 'TranscriptionResult') {
    return {
      ...base,
      resultType: 'TranscriptionResult',
      transcript: typeof body.transcript === 'string' ? body.transcript : null,
      summary: typeof body.summary === 'string' ? body.summary : null,
    } satisfies TranscriptionResult;
  }

  if (body.resultType === 'ProcessMemoryItemResult') {
    return {
      ...base,
      resultType: 'ProcessMemoryItemResult',
      content: typeof body.content === 'string' ? body.content : null,
      transcript: typeof body.transcript === 'string' ? body.transcript : null,
      summary: typeof body.summary === 'string' ? body.summary : null,
    } satisfies ProcessMemoryItemResult;
  }

  return null;
}

/** Internal callback endpoint for AI Agent Service job results. */
export function createInternalAgentResultsRouter(deps: AppDependencies): Router {
  const router = Router();

  router.post(
    '/agent-results',
    asyncHandler(async (req: Request, res: Response) => {
      const eventDraftResult = parseEventDraftAgentResult(req.body);
      if (eventDraftResult) {
        const outcome = await applyEventDraftAgentResult(
          deps.postgres,
          deps.redis.cache,
          eventDraftResult
        );
        res.status(200).json(outcome);
        return;
      }

      const opportunityResult = parseOpportunityAgentResult(req.body);
      if (opportunityResult) {
        const outcome = await applyOpportunityAgentResult(
          deps.postgres,
          deps.redis.cache,
          opportunityResult
        );
        res.status(200).json(outcome);
        return;
      }

      const sponsorScoreResult = parseSponsorScoreAgentResult(req.body);
      if (sponsorScoreResult) {
        const outcome = await applySponsorScoreAgentResult(deps.neo4j, sponsorScoreResult);
        res.status(200).json(outcome);
        return;
      }

      const statusReportResult = parseStatusReportAgentResult(req.body);
      if (statusReportResult) {
        const outcome = await applyStatusReportAgentResult(
          deps.postgres,
          deps.redis.cache,
          statusReportResult
        );
        res.status(200).json(outcome);
        return;
      }

      const briefingResult = parseBriefingAgentResult(req.body);
      if (briefingResult) {
        const outcome = await applyBriefingAgentResult(
          deps.postgres,
          deps.redis.cache,
          briefingResult
        );
        res.status(200).json(outcome);
        return;
      }

      const recommendationResult = parseRecommendationAgentResult(req.body);
      if (recommendationResult) {
        const outcome = await applyRecommendationAgentResult(
          deps.postgres,
          deps.redis.cache,
          recommendationResult
        );
        res.status(200).json(outcome);
        return;
      }

      const memoryResult = parseMemoryAgentJobResult(req.body);
      if (!memoryResult) {
        throw new AppError(400, 'INVALID_BODY', 'Unrecognized agent result payload');
      }

      await applyAgentJobResult(deps.postgres, deps.redis.cache, memoryResult);
      res.status(200).json({ accepted: true, memoryItemId: memoryResult.memoryItemId });
    })
  );

  return router;
}
