import type pg from 'pg';

export interface CreateSessionInput {
  userId: string;
  refreshTokenId: string;
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
}

export async function createSession(pool: pg.Pool, input: CreateSessionInput): Promise<void> {
  await pool.query(
    `INSERT INTO sessions (user_id, refresh_token_id, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      input.userId,
      input.refreshTokenId,
      input.userAgent ?? null,
      input.ipAddress ?? null,
      input.expiresAt,
    ]
  );
}

export async function revokeSession(pool: pg.Pool, refreshTokenId: string): Promise<void> {
  await pool.query(
    `UPDATE sessions SET revoked_at = now()
     WHERE refresh_token_id = $1 AND revoked_at IS NULL`,
    [refreshTokenId]
  );
}

export async function isSessionRevoked(pool: pg.Pool, refreshTokenId: string): Promise<boolean> {
  const result = await pool.query<{ revoked_at: Date | null }>(
    `SELECT revoked_at FROM sessions WHERE refresh_token_id = $1 LIMIT 1`,
    [refreshTokenId]
  );
  const row = result.rows[0];
  return !row || row.revoked_at !== null;
}
