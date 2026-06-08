import type pg from 'pg';
import type { Redis } from 'ioredis';
import { publishNotification } from '../notifications/notificationService.js';
import { replaceMemoryItemEmbeddings } from './memoryEmbeddingRepository.js';
import { publishMemoryLifecycleEvent } from './memoryEventPublisher.js';
import {
  getMemoryItemById,
  setMemoryItemProcessingStatus,
  updateMemoryItemProcessing,
} from './memoryItemRepository.js';

export interface AgentResultEmbedding {
  chunkIndex: number;
  embedding: number[];
}

export interface ProcessMemoryItemResult {
  resultType: 'ProcessMemoryItemResult';
  jobId: string;
  memoryItemId: string;
  userId?: string | null;
  status: 'ready' | 'failed';
  content?: string | null;
  transcript?: string | null;
  summary?: string | null;
  embeddings?: AgentResultEmbedding[];
  error?: string;
}

export interface TranscriptionResult {
  resultType: 'TranscriptionResult';
  jobId: string;
  memoryItemId: string;
  userId?: string | null;
  status: 'ready' | 'failed';
  transcript?: string | null;
  summary?: string | null;
  embeddings?: AgentResultEmbedding[];
  error?: string;
}

export type AgentJobResult = ProcessMemoryItemResult | TranscriptionResult;

export async function applyAgentJobResult(
  pool: pg.Pool,
  redisCache: Redis,
  result: AgentJobResult
): Promise<void> {
  const item = await getMemoryItemById(pool, result.memoryItemId);
  if (!item) {
    return;
  }

  const userId = result.userId ?? item.uploadedBy;

  if (result.status === 'failed') {
    await updateMemoryItemProcessing(pool, result.memoryItemId, {
      processingStatus: 'failed',
    });

    if (userId) {
      await publishNotification(pool, redisCache, {
        userId,
        type: 'memory_item_failed',
        payload: {
          memoryItemId: result.memoryItemId,
          title: item.title,
          message: result.error ?? 'Processing failed',
        },
      });
    }

    await publishMemoryLifecycleEvent(redisCache, {
      type: 'MemoryItemFailed',
      memoryItemId: result.memoryItemId,
      userId,
    });
    return;
  }

  const content =
    result.resultType === 'ProcessMemoryItemResult' ? result.content : item.content;
  const transcript =
    result.resultType === 'TranscriptionResult'
      ? result.transcript ?? item.transcript
      : result.transcript ?? item.transcript;

  await updateMemoryItemProcessing(pool, result.memoryItemId, {
    processingStatus: 'ready',
    content: content ?? undefined,
    transcript: transcript ?? undefined,
    summary: result.summary ?? undefined,
  });

  if (result.embeddings && result.embeddings.length > 0) {
    await replaceMemoryItemEmbeddings(pool, result.memoryItemId, result.embeddings);
  }

  if (userId) {
    await publishNotification(pool, redisCache, {
      userId,
      type: 'memory_item_ready',
      payload: {
        memoryItemId: result.memoryItemId,
        title: item.title,
      },
    });
  }

  await publishMemoryLifecycleEvent(redisCache, {
    type: 'MemoryItemReady',
    memoryItemId: result.memoryItemId,
    userId,
  });
}

export async function markMemoryItemProcessing(
  pool: pg.Pool,
  memoryItemId: string
): Promise<void> {
  await setMemoryItemProcessingStatus(pool, memoryItemId, 'processing');
}
