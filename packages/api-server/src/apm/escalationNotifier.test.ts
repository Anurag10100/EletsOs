import { describe, expect, it, vi } from 'vitest';
import { handleRiskFlagCreated } from './escalationNotifier.js';

describe('escalationNotifier', () => {
  it('notifies the event lead and task owner for new risk flags', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM risk_flags') && sql.includes('WHERE event_id')) {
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
                lead_user_id: 'lead-1',
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('assignee_id FROM tasks')) {
          return { rows: [{ assignee_id: 'user-1' }] };
        }
        if (sql.includes('risk_flag_notifications')) {
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO notification_log')) {
          return {
            rows: [
              {
                id: 'notif-1',
                user_id: 'lead-1',
                type: 'risk_flag_escalation',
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

    await handleRiskFlagCreated(
      { postgres: postgres as never, redisCache: redisCache as never, reescalationIntervalMs: 86_400_000 },
      {
        type: 'RiskFlagCreated',
        riskFlagId: 'risk-1',
        eventId: 'event-1',
        taskId: 'task-1',
        milestoneId: null,
        severity: 'high',
        reason: 'Task is overdue',
        at: '2026-06-08T00:00:00Z',
      }
    );

    expect(redisCache.publish).toHaveBeenCalled();
  });
});
