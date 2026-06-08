import type pg from 'pg';
import type { Redis } from 'ioredis';
import { publishNotification } from '../notifications/notificationService.js';

export interface KnowledgeQueryCitation {
  memoryItemId: string;
  title: string;
  score: number;
}

export interface KnowledgeQueryJobResult {
  resultType: 'KnowledgeQueryResult';
  jobId: string;
  userId: string;
  sessionId: string;
  status: 'ready' | 'failed';
  answer: string;
  citations: KnowledgeQueryCitation[];
  empty: boolean;
  ambiguous: boolean;
  model?: string;
  provider?: string;
  error?: string;
}

export async function applyKnowledgeQueryResult(
  pool: pg.Pool,
  redisCache: Redis,
  result: KnowledgeQueryJobResult
): Promise<void> {
  await publishNotification(pool, redisCache, {
    userId: result.userId,
    type: result.status === 'failed' ? 'knowledge_query_failed' : 'knowledge_query_ready',
    payload: {
      jobId: result.jobId,
      sessionId: result.sessionId,
      answer: result.answer,
      citations: result.citations,
      empty: result.empty,
      ambiguous: result.ambiguous,
      model: result.model ?? null,
      provider: result.provider ?? null,
      error: result.error ?? null,
    },
  });
}
