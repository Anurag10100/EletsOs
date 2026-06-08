import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../auth/jwt.js';
import { createMockDeps } from '../../../test/helpers.js';

describe('notification routes', () => {
  it('publishes via POST /internal/notifications', async () => {
    const publish = vi.fn(async () => 1);
    const insertRow = {
      id: '22222222-2222-2222-2222-222222222222',
      user_id: '11111111-1111-1111-1111-111111111111',
      type: 'system.ping',
      payload: { message: 'Hello' },
      status: 'delivered' as const,
      created_at: new Date('2026-06-08T00:00:00Z'),
      read_at: null,
    };

    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('INSERT INTO notification_log')) {
          return { rows: [insertRow] };
        }
        throw new Error(`Unexpected query: ${sql}`);
      }),
      end: async () => undefined,
    };

    const cache = {
      publish,
      ping: async () => 'PONG',
      quit: async () => 'OK',
    };

    const deps = createMockDeps({
      postgres: postgres as never,
      redis: {
        queue: cache as never,
        cache: cache as never,
        subscriber: cache as never,
      },
    });
    const app = createApp(deps);

    const res = await request(app)
      .post('/internal/notifications')
      .set('X-Forwarded-For', '10.0.0.5')
      .send({
        userId: insertRow.user_id,
        type: insertRow.type,
        payload: insertRow.payload,
      });

    expect(res.status).toBe(201);
    expect(res.body.notification.type).toBe('system.ping');
    expect(publish).toHaveBeenCalledOnce();
  });

  it('lists notifications for authenticated user', async () => {
    const userId = '11111111-1111-1111-1111-111111111111';
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM notification_log') && sql.includes('ORDER BY')) {
          return {
            rows: [
              {
                id: '22222222-2222-2222-2222-222222222222',
                user_id: userId,
                type: 'system.ping',
                payload: { message: 'Hello' },
                status: 'delivered',
                created_at: new Date('2026-06-08T00:00:00Z'),
                read_at: null,
              },
            ],
          };
        }
        if (sql.includes('COUNT(*)')) {
          return { rows: [{ count: '1' }] };
        }
        throw new Error(`Unexpected query: ${sql}`);
      }),
      end: async () => undefined,
    };

    const deps = createMockDeps({ postgres: postgres as never });
    const token = signAccessToken(
      { userId, email: 'admin@eletsos.local', role: 'admin' },
      deps.env.JWT_ACCESS_SECRET,
      deps.env.JWT_ACCESS_TTL_SECONDS
    );
    const app = createApp(deps);

    const res = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.unreadCount).toBe(1);
    expect(res.body.notifications).toHaveLength(1);
  });
});
