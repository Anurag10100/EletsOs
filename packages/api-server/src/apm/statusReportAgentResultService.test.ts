import { describe, expect, it, vi } from 'vitest';
import {
  applyStatusReportAgentResult,
  parseStatusReportAgentResult,
} from './statusReportAgentResultService.js';

describe('statusReportAgentResultService', () => {
  it('parses StatusReportResult payloads', () => {
    const parsed = parseStatusReportAgentResult({
      resultType: 'StatusReportResult',
      jobId: 'job-1',
      eventId: 'event-1',
      userId: 'user-1',
      status: 'ready',
      content: '# Status Report',
      summary: {
        completionPercent: 40,
        tasksCompleted: 2,
        tasksOverdue: 1,
        tasksTotal: 5,
        activeRiskFlags: 1,
        upcomingMilestones: ['Commercial Execution'],
        pipelineWeighted: 250000,
        pipelineDealCount: 2,
      },
    });

    expect(parsed?.resultType).toBe('StatusReportResult');
    expect(parsed?.summary?.completionPercent).toBe(40);
  });

  it('stores ready reports and notifies the requester', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('INSERT INTO event_status_reports')) {
          return {
            rows: [
              {
                id: 'report-1',
                event_id: 'event-1',
                job_id: 'job-1',
                requested_by: 'user-1',
                content: '# Status Report',
                summary: {
                  completionPercent: 40,
                  tasksCompleted: 2,
                  tasksOverdue: 1,
                  tasksTotal: 5,
                  activeRiskFlags: 1,
                  upcomingMilestones: [],
                  pipelineWeighted: 250000,
                  pipelineDealCount: 2,
                },
                generated_at: '2026-06-08T00:00:00Z',
                created_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('INSERT INTO notification_log')) {
          return {
            rows: [
              {
                id: 'notif-1',
                user_id: 'user-1',
                type: 'status_report_ready',
                payload: {},
                status: 'delivered',
                created_at: new Date('2026-06-08T00:00:00Z'),
                read_at: null,
              },
            ],
          };
        }
        return { rows: [] };
      }),
    };

    const redisCache = { publish: vi.fn(async () => 1) };

    const outcome = await applyStatusReportAgentResult(postgres as never, redisCache as never, {
      resultType: 'StatusReportResult',
      jobId: 'job-1',
      eventId: 'event-1',
      userId: 'user-1',
      status: 'ready',
      content: '# Status Report',
      summary: {
        completionPercent: 40,
        tasksCompleted: 2,
        tasksOverdue: 1,
        tasksTotal: 5,
        activeRiskFlags: 1,
        upcomingMilestones: [],
        pipelineWeighted: 250000,
        pipelineDealCount: 2,
      },
    });

    expect(outcome.status).toBe('ready');
    expect(redisCache.publish).toHaveBeenCalled();
  });
});
