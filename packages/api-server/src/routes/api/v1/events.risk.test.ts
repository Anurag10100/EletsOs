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

describe('risk flag routes', () => {
  it('acknowledges an open risk flag with optional note', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('UPDATE risk_flags') && sql.includes('acknowledged_at')) {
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
                acknowledged_at: '2026-06-08T01:00:00Z',
                acknowledged_by: '11111111-1111-1111-1111-111111111111',
                acknowledgment_note: 'Vendor delay',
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
      .patch('/api/v1/events/event-1/risk-flags/risk-1/acknowledge')
      .set(authHeader(deps))
      .send({ note: 'Vendor delay' });

    expect(res.status).toBe(200);
    expect(res.body.riskFlag.acknowledgmentNote).toBe('Vendor delay');
  });
});
