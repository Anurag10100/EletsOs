import bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../auth/jwt.js';
import { REFRESH_COOKIE_NAME } from '../../../auth/cookies.js';
import { createMockDeps } from '../../../test/helpers.js';

const testUser = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'admin@eletsos.local',
  password_hash: '',
  display_name: 'EletsOS Admin',
  role: 'admin' as const,
  status: 'active' as const,
};

describe('auth routes', () => {
  it('logs in with valid credentials and sets refresh cookie', async () => {
    const passwordHash = await bcrypt.hash('ChangeMe123!', 12);
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM users WHERE email')) {
          return { rows: [{ ...testUser, password_hash: passwordHash }] };
        }
        if (sql.includes('INSERT INTO sessions')) {
          return { rows: [] };
        }
        throw new Error(`Unexpected query: ${sql}`);
      }),
      end: async () => undefined,
    };

    const redisStore = new Map<string, string>();
    const cache = {
      set: vi.fn(async (key: string, value: string) => {
        redisStore.set(key, value);
        return 'OK';
      }),
      get: vi.fn(async (key: string) => redisStore.get(key) ?? null),
      del: vi.fn(async (key: string) => redisStore.delete(key)),
      ping: async () => 'PONG',
      quit: async () => 'OK',
    };

    const deps = createMockDeps({
      postgres: postgres as never,
      redis: { queue: cache as never, cache: cache as never },
    });
    const app = createApp(deps);

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@eletsos.local', password: 'ChangeMe123!' });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('admin@eletsos.local');
    expect(res.body.accessToken).toBeTypeOf('string');
    expect(res.headers['set-cookie']?.[0]).toContain(`${REFRESH_COOKIE_NAME}=`);
  });

  it('rejects invalid credentials', async () => {
    const postgres = {
      query: vi.fn(async () => ({ rows: [] })),
      end: async () => undefined,
    };
    const deps = createMockDeps({ postgres: postgres as never });
    const app = createApp(deps);

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@eletsos.local', password: 'wrong' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns current user from GET /auth/me with bearer token', async () => {
    const deps = createMockDeps();
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM users WHERE id')) {
          return {
            rows: [
              {
                id: testUser.id,
                email: testUser.email,
                display_name: testUser.display_name,
                role: testUser.role,
                status: testUser.status,
              },
            ],
          };
        }
        throw new Error(`Unexpected query: ${sql}`);
      }),
      end: async () => undefined,
    };
    deps.postgres = postgres as never;

    const token = signAccessToken(
      { userId: testUser.id, email: testUser.email, role: testUser.role },
      deps.env.JWT_ACCESS_SECRET,
      deps.env.JWT_ACCESS_TTL_SECONDS
    );

    const app = createApp(deps);
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user.displayName).toBe('EletsOS Admin');
  });
});
