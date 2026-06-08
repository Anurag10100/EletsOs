import type { Redis } from 'ioredis';
import type pg from 'pg';
import { publishNotification } from '../notifications/notificationService.js';
import { publishWorkspaceEvent } from './workspaceEventPublisher.js';
import { createStatusReport, type StatusReportSummary } from './statusReportRepository.js';

export interface StatusReportResultPayload {
  resultType: 'StatusReportResult';
  jobId: string;
  eventId: string;
  userId: string;
  status: 'ready' | 'failed';
  content?: string;
  summary?: StatusReportSummary;
  error?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseSummary(raw: unknown): StatusReportSummary | undefined {
  if (!isObject(raw)) {
    return undefined;
  }
  return {
    completionPercent: Number(raw.completionPercent) || 0,
    tasksCompleted: Number(raw.tasksCompleted) || 0,
    tasksOverdue: Number(raw.tasksOverdue) || 0,
    tasksTotal: Number(raw.tasksTotal) || 0,
    activeRiskFlags: Number(raw.activeRiskFlags) || 0,
    upcomingMilestones: Array.isArray(raw.upcomingMilestones)
      ? raw.upcomingMilestones.filter((item): item is string => typeof item === 'string')
      : [],
    pipelineWeighted:
      typeof raw.pipelineWeighted === 'number' ? raw.pipelineWeighted : null,
    pipelineDealCount: Number(raw.pipelineDealCount) || 0,
  };
}

export function parseStatusReportAgentResult(body: unknown): StatusReportResultPayload | null {
  if (!isObject(body) || body.resultType !== 'StatusReportResult') {
    return null;
  }
  if (typeof body.eventId !== 'string' || typeof body.jobId !== 'string') {
    return null;
  }

  return {
    resultType: 'StatusReportResult',
    jobId: body.jobId,
    eventId: body.eventId,
    userId: typeof body.userId === 'string' ? body.userId : '',
    status: body.status === 'failed' ? 'failed' : 'ready',
    content: typeof body.content === 'string' ? body.content : undefined,
    summary: parseSummary(body.summary),
    error: typeof body.error === 'string' ? body.error : undefined,
  };
}

export async function applyStatusReportAgentResult(
  pool: pg.Pool,
  redisCache: Redis,
  result: StatusReportResultPayload
) {
  if (result.status === 'failed' || !result.content || !result.summary) {
    if (result.userId) {
      await publishNotification(pool, redisCache, {
        userId: result.userId,
        type: 'status_report_failed',
        payload: {
          eventId: result.eventId,
          message: result.error ?? 'Status report generation failed.',
        },
      });
    }
    return { status: 'failed' as const };
  }

  const report = await createStatusReport(pool, {
    eventId: result.eventId,
    jobId: result.jobId,
    requestedBy: result.userId || null,
    content: result.content,
    summary: result.summary,
  });

  await publishNotification(pool, redisCache, {
    userId: result.userId,
    type: 'status_report_ready',
    payload: {
      eventId: result.eventId,
      reportId: report.id,
      jobId: result.jobId,
      message: `Status report ready for ${result.eventId}.`,
    },
  });

  await publishWorkspaceEvent(redisCache, {
    type: 'StatusReportReady',
    eventId: result.eventId,
    reportId: report.id,
    jobId: result.jobId,
    at: report.generatedAt,
  });

  return { status: 'ready' as const, report };
}
