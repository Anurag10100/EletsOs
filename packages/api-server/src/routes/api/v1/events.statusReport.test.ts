import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../auth/jwt.js';
import { createMockDeps } from '../../../test/helpers.js';

function authHeader(deps: ReturnType<typeof createMockDeps>) {
  const token = signAccessToken(
    {
      userId: '11111111-1111-1111-1111-111111111111',
      email: 'user@eletsos.local',
      role: 'user',
    },
    deps.env.JWT_ACCESS_SECRET,
    deps.env.JWT_ACCESS_TTL_SECONDS
  );
  return { Authorization: `Bearer ${token}` };
}

describe('status report routes', () => {
  it('lists generated status reports for an event', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM events WHERE id')) {
          return {
            rows: [
              {
                id: 'event-1',
                title: 'BFSI Forum',
                vertical: 'BFSI',
                status: 'active',
                event_date: null,
                revenue_target: null,
                source_draft_id: null,
                lead_user_id: null,
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('FROM event_status_reports')) {
          return {
            rows: [
              {
                id: 'report-1',
                event_id: 'event-1',
                job_id: 'job-1',
                requested_by: '11111111-1111-1111-1111-111111111111',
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
        return { rows: [] };
      }),
    };

    const deps = createMockDeps({ postgres: postgres as never });
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/events/event-1/status-reports')
      .set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.reports[0].content).toContain('Status Report');
  });
});
