import { readFile } from 'node:fs/promises';
import type pg from 'pg';
import { markMemoryItemProcessing } from './memoryAgentResultService.js';
import { getMemoryItemById } from './memoryItemRepository.js';
import type { MemoryContentType } from './types.js';

const TEXT_MIME_TYPES = new Set(['text/plain', 'text/markdown', 'application/json']);
const TRANSCRIPTION_CONTENT_TYPES = new Set<MemoryContentType>(['audio', 'video']);

export interface DispatchMemoryProcessingInput {
  memoryItemId: string;
  userId: string | null;
  mimeType?: string;
}

export interface DispatchMemoryProcessingDeps {
  postgres: pg.Pool;
  aiAgentServiceUrl: string;
}

async function resolveTextContent(
  content: string | null,
  filePath: string | null,
  mimeType?: string
): Promise<string | null> {
  if (content?.trim()) {
    return content;
  }
  if (filePath && mimeType && TEXT_MIME_TYPES.has(mimeType)) {
    return readFile(filePath, 'utf8');
  }
  return null;
}

export async function dispatchMemoryItemProcessing(
  deps: DispatchMemoryProcessingDeps,
  input: DispatchMemoryProcessingInput
): Promise<{ jobId: string; taskType: string }> {
  const item = await getMemoryItemById(deps.postgres, input.memoryItemId);
  if (!item) {
    throw new Error(`Memory item not found: ${input.memoryItemId}`);
  }

  await markMemoryItemProcessing(deps.postgres, input.memoryItemId);

  const taskType = TRANSCRIPTION_CONTENT_TYPES.has(item.contentType)
    ? 'TranscribeRecording'
    : 'ProcessMemoryItem';

  const content = await resolveTextContent(item.content, item.filePath, input.mimeType);

  const response = await fetch(`${deps.aiAgentServiceUrl.replace(/\/$/, '')}/agent/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task_type: taskType,
      payload: {
        memoryItemId: item.id,
        userId: input.userId,
        title: item.title,
        contentType: item.contentType,
        content,
        transcript: item.transcript,
        filePath: item.filePath,
        mimeType: input.mimeType ?? null,
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`AI Agent job dispatch failed (${response.status}): ${body}`);
  }

  const payload = (await response.json()) as { job_id: string; status: string };
  return { jobId: payload.job_id, taskType };
}

export function resolveContentTypeFromMime(mimeType: string): 'document' | 'audio' | 'video' | 'note' {
  if (mimeType.startsWith('audio/')) {
    return 'audio';
  }
  if (mimeType.startsWith('video/')) {
    return 'video';
  }
  if (mimeType === 'text/plain' || mimeType === 'text/markdown') {
    return 'note';
  }
  return 'document';
}

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'video/mp4',
  'video/quicktime',
  'video/webm',
]);

export function extensionForMime(mimeType: string): string {
  switch (mimeType) {
    case 'application/pdf':
      return '.pdf';
    case 'application/msword':
      return '.doc';
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return '.docx';
    case 'text/plain':
      return '.txt';
    case 'text/markdown':
      return '.md';
    case 'audio/mpeg':
      return '.mp3';
    case 'audio/wav':
    case 'audio/x-wav':
      return '.wav';
    case 'audio/mp4':
      return '.m4a';
    case 'video/mp4':
      return '.mp4';
    case 'video/quicktime':
      return '.mov';
    case 'video/webm':
      return '.webm';
    default:
      return '.bin';
  }
}
