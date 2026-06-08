import type pg from 'pg';
import type { UserRecord } from './types.js';

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  display_name: string;
  role: UserRecord['role'];
  status: UserRecord['status'];
}

export async function findUserByEmail(pool: pg.Pool, email: string): Promise<UserRecord | null> {
  const result = await pool.query<UserRow>(
    `SELECT id, email, password_hash, display_name, role, status
     FROM users WHERE email = $1 LIMIT 1`,
    [email.toLowerCase()]
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    displayName: row.display_name,
    role: row.role,
    status: row.status,
  };
}

export async function listActiveUserIds(pool: pg.Pool): Promise<string[]> {
  const result = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE status = 'active' ORDER BY created_at`
  );
  return result.rows.map((row) => row.id);
}

export async function findUserById(pool: pg.Pool, userId: string): Promise<Omit<UserRecord, 'passwordHash'> | null> {
  const result = await pool.query<Omit<UserRow, 'password_hash'>>(
    `SELECT id, email, display_name, role, status
     FROM users WHERE id = $1 LIMIT 1`,
    [userId]
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    status: row.status,
  };
}
