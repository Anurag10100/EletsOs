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

describe('event workspace routes', () => {
  it('returns workspace payload with milestones and risk flags', async () => {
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
                event_date: '2026-09-15',
                revenue_target: '500000',
                source_draft_id: 'draft-1',
                lead_user_id: null,
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('FROM milestones m')) {
          return {
            rows: [
              {
                id: 'milestone-1',
                title: 'Commercial Execution',
                status: 'upcoming',
                due_date: '2026-06-01',
                task_count: '1',
                completed_count: '0',
              },
            ],
          };
        }
        if (sql.includes('FROM tasks t')) {
          return {
            rows: [
              {
                id: 'task-1',
                event_id: 'event-1',
                title: 'Secure anchor sponsor',
                description: null,
                milestone_id: 'milestone-1',
                milestone_title: 'Commercial Execution',
                due_date: '2026-06-01',
                status: 'todo',
                assignee_id: null,
                assignee_name: null,
                generated_by_system: true,
              },
            ],
          };
        }
        if (sql.includes('FROM task_dependencies')) {
          return { rows: [] };
        }
        if (sql.includes('FROM risk_flags')) {
          return {
            rows: [
              {
                id: 'risk-1',
                event_id: 'event-1',
                task_id: 'task-1',
                milestone_id: null,
                severity: 'high',
                status: 'open',
                reason: 'Task is overdue',
                created_at: '2026-06-08T00:00:00Z',
                acknowledged_at: null,
                acknowledged_by: null,
                acknowledgment_note: null,
              },
            ],
          };
        }
        if (sql.includes('FROM users WHERE status')) {
          return { rows: [{ id: 'user-1', display_name: 'Sales User' }] };
        }
        return { rows: [] };
      }),
    };

    const deps = createMockDeps({ postgres: postgres as never });
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/events/event-1/workspace')
      .set(authHeader(deps));

    expect(res.status).toBe(200);
    expect(res.body.event.title).toBe('BFSI Forum');
    expect(res.body.tasks[0].generatedBySystem).toBe(true);
    expect(res.body.riskFlags).toHaveLength(1);
  });
});
