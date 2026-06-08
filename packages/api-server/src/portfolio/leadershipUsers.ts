import type pg from 'pg';

export async function listLeadershipUserIds(pool: pg.Pool): Promise<string[]> {
  const result = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE role IN ('admin', 'manager') AND status = 'active'`
  );
  return result.rows.map((row) => row.id);
}
