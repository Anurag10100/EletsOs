import type pg from 'pg';

export interface RiskFlagSummary {
  id: string;
  eventId: string;
  taskId: string | null;
  milestoneId: string | null;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'resolved';
  reason: string;
  createdAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  acknowledgmentNote: string | null;
}

interface RiskFlagRow {
  id: string;
  event_id: string;
  task_id: string | null;
  milestone_id: string | null;
  severity: string;
  status: string;
  reason: string;
  created_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  acknowledgment_note: string | null;
}

function mapRow(row: RiskFlagRow): RiskFlagSummary {
  return {
    id: row.id,
    eventId: row.event_id,
    taskId: row.task_id,
    milestoneId: row.milestone_id,
    severity: row.severity as RiskFlagSummary['severity'],
    status: row.status as RiskFlagSummary['status'],
    reason: row.reason,
    createdAt: row.created_at,
    acknowledgedAt: row.acknowledged_at,
    acknowledgedBy: row.acknowledged_by,
    acknowledgmentNote: row.acknowledgment_note,
  };
}

export async function listOpenRiskFlagsForEvent(
  pool: pg.Pool,
  eventId: string
): Promise<RiskFlagSummary[]> {
  const result = await pool.query<RiskFlagRow>(
    `SELECT id, event_id, task_id, milestone_id, severity, status, reason, created_at,
            acknowledged_at, acknowledged_by, acknowledgment_note
     FROM risk_flags
     WHERE event_id = $1 AND status = 'open'
     ORDER BY created_at DESC`,
    [eventId]
  );
  return result.rows.map(mapRow);
}

export async function getRiskFlagById(
  pool: pg.Pool,
  eventId: string,
  flagId: string
): Promise<RiskFlagSummary | null> {
  const result = await pool.query<RiskFlagRow>(
    `SELECT id, event_id, task_id, milestone_id, severity, status, reason, created_at,
            acknowledged_at, acknowledged_by, acknowledgment_note
     FROM risk_flags
     WHERE event_id = $1 AND id = $2`,
    [eventId, flagId]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function findOpenRiskFlagForTask(
  pool: pg.Pool,
  eventId: string,
  taskId: string
): Promise<RiskFlagSummary | null> {
  const result = await pool.query<RiskFlagRow>(
    `SELECT id, event_id, task_id, milestone_id, severity, status, reason, created_at,
            acknowledged_at, acknowledged_by, acknowledgment_note
     FROM risk_flags
     WHERE event_id = $1 AND task_id = $2 AND status = 'open'
     LIMIT 1`,
    [eventId, taskId]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function findOpenRiskFlagForMilestone(
  pool: pg.Pool,
  eventId: string,
  milestoneId: string
): Promise<RiskFlagSummary | null> {
  const result = await pool.query<RiskFlagRow>(
    `SELECT id, event_id, task_id, milestone_id, severity, status, reason, created_at,
            acknowledged_at, acknowledged_by, acknowledgment_note
     FROM risk_flags
     WHERE event_id = $1 AND milestone_id = $2 AND status = 'open'
     LIMIT 1`,
    [eventId, milestoneId]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function createRiskFlag(
  pool: pg.Pool,
  input: {
    eventId: string;
    taskId?: string | null;
    milestoneId?: string | null;
    severity: 'low' | 'medium' | 'high';
    reason: string;
  }
): Promise<RiskFlagSummary> {
  const result = await pool.query<RiskFlagRow>(
    `INSERT INTO risk_flags (event_id, task_id, milestone_id, severity, status, reason)
     VALUES ($1, $2, $3, $4, 'open', $5)
     RETURNING id, event_id, task_id, milestone_id, severity, status, reason, created_at,
               acknowledged_at, acknowledged_by, acknowledgment_note`,
    [
      input.eventId,
      input.taskId ?? null,
      input.milestoneId ?? null,
      input.severity,
      input.reason,
    ]
  );
  return mapRow(result.rows[0]!);
}

export async function resolveRiskFlag(pool: pg.Pool, flagId: string): Promise<RiskFlagSummary | null> {
  const result = await pool.query<RiskFlagRow>(
    `UPDATE risk_flags
     SET status = 'resolved', resolved_at = now()
     WHERE id = $1 AND status = 'open'
     RETURNING id, event_id, task_id, milestone_id, severity, status, reason, created_at,
               acknowledged_at, acknowledged_by, acknowledgment_note`,
    [flagId]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function acknowledgeRiskFlag(
  pool: pg.Pool,
  eventId: string,
  flagId: string,
  userId: string,
  note: string | null
): Promise<RiskFlagSummary | null> {
  const result = await pool.query<RiskFlagRow>(
    `UPDATE risk_flags
     SET acknowledged_at = now(),
         acknowledged_by = $3,
         acknowledgment_note = $4
     WHERE event_id = $1 AND id = $2 AND status = 'open'
     RETURNING id, event_id, task_id, milestone_id, severity, status, reason, created_at,
               acknowledged_at, acknowledged_by, acknowledgment_note`,
    [eventId, flagId, userId, note]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function wasRiskFlagNotifiedRecently(
  pool: pg.Pool,
  flagId: string,
  userId: string,
  reescalationIntervalMs: number
): Promise<boolean> {
  const result = await pool.query<{ notified_at: string; last_renotified_at: string | null }>(
    `SELECT notified_at, last_renotified_at
     FROM risk_flag_notifications
     WHERE risk_flag_id = $1 AND user_id = $2`,
    [flagId, userId]
  );
  const row = result.rows[0];
  if (!row) {
    return false;
  }
  const lastSent = row.last_renotified_at ?? row.notified_at;
  const elapsed = Date.now() - new Date(lastSent).getTime();
  return elapsed < reescalationIntervalMs;
}

export async function recordRiskFlagNotification(
  pool: pg.Pool,
  flagId: string,
  userId: string,
  isRenotification: boolean
): Promise<void> {
  if (isRenotification) {
    await pool.query(
      `UPDATE risk_flag_notifications
       SET last_renotified_at = now()
       WHERE risk_flag_id = $1 AND user_id = $2`,
      [flagId, userId]
    );
    return;
  }
  await pool.query(
    `INSERT INTO risk_flag_notifications (risk_flag_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT (risk_flag_id, user_id) DO NOTHING`,
    [flagId, userId]
  );
}
