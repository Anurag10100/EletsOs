import { randomUUID } from 'node:crypto';

export interface KnowledgeQueryInput {
  query: string;
  sessionId?: string | null;
  userId: string;
}

export interface KnowledgeQueryCitation {
  memoryItemId: string;
  title: string;
  score: number;
}

export interface KnowledgeQueryResult {
  mode: 'sync' | 'async';
  jobId?: string;
  sessionId: string;
  answer?: string;
  citations: KnowledgeQueryCitation[];
  empty: boolean;
  ambiguous: boolean;
  model?: string;
  provider?: string;
}

export interface KnowledgeQueryServiceDeps {
  aiAgentServiceUrl: string;
  syncTimeoutMs: number;
}

interface AgentKnowledgeCitation {
  memory_item_id: string;
  title: string;
  score: number;
}

interface AgentKnowledgeResponse {
  answer: string;
  citations: AgentKnowledgeCitation[];
  session_id: string;
  empty: boolean;
  ambiguous: boolean;
  model: string;
  provider: string;
}

function mapAgentResponse(payload: AgentKnowledgeResponse): Omit<KnowledgeQueryResult, 'mode' | 'jobId'> {
  return {
    sessionId: payload.session_id,
    answer: payload.answer,
    citations: payload.citations.map((citation) => ({
      memoryItemId: citation.memory_item_id,
      title: citation.title,
      score: citation.score,
    })),
    empty: payload.empty,
    ambiguous: payload.ambiguous,
    model: payload.model,
    provider: payload.provider,
  };
}

async function dispatchAsyncKnowledgeQuery(
  deps: KnowledgeQueryServiceDeps,
  input: KnowledgeQueryInput,
  sessionId: string
): Promise<KnowledgeQueryResult> {
  const response = await fetch(`${deps.aiAgentServiceUrl.replace(/\/$/, '')}/agent/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task_type: 'KnowledgeQuery',
      payload: {
        query: input.query,
        sessionId,
        userId: input.userId,
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Knowledge query job dispatch failed (${response.status}): ${body}`);
  }

  const payload = (await response.json()) as { job_id: string };
  return {
    mode: 'async',
    jobId: payload.job_id,
    sessionId,
    citations: [],
    empty: false,
    ambiguous: false,
  };
}

/** Run a knowledge query synchronously, falling back to async when the sync call times out. */
export async function submitKnowledgeQuery(
  deps: KnowledgeQueryServiceDeps,
  input: KnowledgeQueryInput
): Promise<KnowledgeQueryResult> {
  const sessionId = input.sessionId?.trim() || randomUUID();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), deps.syncTimeoutMs);

  try {
    const response = await fetch(`${deps.aiAgentServiceUrl.replace(/\/$/, '')}/agent/knowledge-query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: input.query,
        session_id: sessionId,
        user_id: input.userId,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Knowledge query failed (${response.status}): ${body}`);
    }

    const payload = (await response.json()) as AgentKnowledgeResponse;
    return {
      mode: 'sync',
      ...mapAgentResponse(payload),
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return dispatchAsyncKnowledgeQuery(deps, input, sessionId);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
