import { describe, expect, it, vi } from 'vitest';
import { evaluateEventRisks } from './riskDetectionService.js';

describe('riskDetectionService', () => {
  it('creates overdue task risk flags and publishes events', async () => {
    const today = new Date().toISOString().slice(0, 10);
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
                revenue_target: null,
                source_draft_id: null,
                lead_user_id: 'lead-1',
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('due_date < $2::date')) {
          return {
            rows: [
              {
                id: 'task-1',
                title: 'Secure anchor sponsor',
                due_date: '2026-01-01',
                status: 'todo',
                assignee_id: 'user-1',
              },
            ],
          };
        }
        if (sql.includes('blocker.status <>')) {
          return { rows: [] };
        }
        if (sql.includes('FROM milestones m')) {
          return { rows: [] };
        }
        if (sql.includes('FROM risk_flags') && sql.includes("status = 'open'")) {
          if (sql.includes('task_id = $2')) {
            return { rows: [] };
          }
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO risk_flags')) {
          return {
            rows: [
              {
                id: 'risk-1',
                event_id: 'event-1',
                task_id: 'task-1',
                milestone_id: null,
                severity: 'high',
                status: 'open',
                reason: 'Task "Secure anchor sponsor" is overdue (due 2026-01-01).',
                created_at: '2026-06-08T00:00:00Z',
                acknowledged_at: null,
                acknowledged_by: null,
                acknowledgment_note: null,
              },
            ],
          };
        }
        if (sql.includes('SELECT status, due_date FROM tasks WHERE id')) {
          return { rows: [{ status: 'todo', due_date: '2026-01-01' }] };
        }
        return { rows: [] };
      }),
    };

    const redisCache = { publish: vi.fn(async () => 1) };

    const outcome = await evaluateEventRisks(postgres as never, redisCache as never, 'event-1');

    expect(outcome.created).toBe(1);
    expect(redisCache.publish).toHaveBeenCalled();
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
