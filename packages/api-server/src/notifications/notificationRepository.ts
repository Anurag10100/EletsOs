import type pg from 'pg';
import type { NotificationRecord } from './types.js';

interface NotificationRow {
  id: string;
  user_id: string;
  type: string;
  payload: Record<string, unknown>;
  status: NotificationRecord['status'];
  created_at: Date;
  read_at: Date | null;
}

function mapRow(row: NotificationRow): NotificationRecord {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    payload: row.payload ?? {},
    status: row.status,
    createdAt: row.created_at.toISOString(),
    readAt: row.read_at ? row.read_at.toISOString() : null,
  };
}

export async function insertNotification(
  pool: pg.Pool,
  input: { userId: string; type: string; payload: Record<string, unknown> }
): Promise<NotificationRecord> {
  const result = await pool.query<NotificationRow>(
    `INSERT INTO notification_log (user_id, type, payload, status)
     VALUES ($1, $2, $3, 'delivered')
     RETURNING id, user_id, type, payload, status, created_at, read_at`,
    [input.userId, input.type, input.payload]
  );
  return mapRow(result.rows[0]!);
}

export async function listNotificationsForUser(
  pool: pg.Pool,
  userId: string,
  limit = 50
): Promise<NotificationRecord[]> {
  const result = await pool.query<NotificationRow>(
    `SELECT id, user_id, type, payload, status, created_at, read_at
     FROM notification_log
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, limit]
  );
  return result.rows.map(mapRow);
}

export async function markNotificationRead(
  pool: pg.Pool,
  notificationId: string,
  userId: string
): Promise<NotificationRecord | null> {
  const result = await pool.query<NotificationRow>(
    `UPDATE notification_log
     SET status = 'read', read_at = now()
     WHERE id = $1 AND user_id = $2
     RETURNING id, user_id, type, payload, status, created_at, read_at`,
    [notificationId, userId]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function countUnreadNotifications(pool: pg.Pool, userId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM notification_log
     WHERE user_id = $1 AND status <> 'read'`,
    [userId]
  );
  return Number.parseInt(result.rows[0]?.count ?? '0', 10);
}
