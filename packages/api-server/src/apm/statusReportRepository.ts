import type pg from 'pg';

export interface StatusReportSummary {
  completionPercent: number;
  tasksCompleted: number;
  tasksOverdue: number;
  tasksTotal: number;
  activeRiskFlags: number;
  upcomingMilestones: string[];
  pipelineWeighted: number | null;
  pipelineDealCount: number;
}

export interface StatusReportRecord {
  id: string;
  eventId: string;
  jobId: string;
  requestedBy: string | null;
  content: string;
  summary: StatusReportSummary;
  generatedAt: string;
  createdAt: string;
}

interface ReportRow {
  id: string;
  event_id: string;
  job_id: string;
  requested_by: string | null;
  content: string;
  summary: StatusReportSummary;
  generated_at: string;
  created_at: string;
}

function mapRow(row: ReportRow): StatusReportRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    jobId: row.job_id,
    requestedBy: row.requested_by,
    content: row.content,
    summary: row.summary,
    generatedAt: row.generated_at,
    createdAt: row.created_at,
  };
}

export async function createStatusReport(
  pool: pg.Pool,
  input: {
    eventId: string;
    jobId: string;
    requestedBy: string | null;
    content: string;
    summary: StatusReportSummary;
  }
): Promise<StatusReportRecord> {
  const result = await pool.query<ReportRow>(
    `INSERT INTO event_status_reports (event_id, job_id, requested_by, content, summary)
     VALUES ($1, $2, $3, $4, $5::jsonb)
     RETURNING id, event_id, job_id, requested_by, content, summary, generated_at, created_at`,
    [input.eventId, input.jobId, input.requestedBy, input.content, JSON.stringify(input.summary)]
  );
  return mapRow(result.rows[0]!);
}

export async function listStatusReportsForEvent(
  pool: pg.Pool,
  eventId: string
): Promise<StatusReportRecord[]> {
  const result = await pool.query<ReportRow>(
    `SELECT id, event_id, job_id, requested_by, content, summary, generated_at, created_at
     FROM event_status_reports
     WHERE event_id = $1
     ORDER BY generated_at DESC`,
    [eventId]
  );
  return result.rows.map(mapRow);
}

export async function getStatusReportById(
  pool: pg.Pool,
  eventId: string,
  reportId: string
): Promise<StatusReportRecord | null> {
  const result = await pool.query<ReportRow>(
    `SELECT id, event_id, job_id, requested_by, content, summary, generated_at, created_at
     FROM event_status_reports
     WHERE event_id = $1 AND id = $2`,
    [eventId, reportId]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function getStatusReportByJobId(
  pool: pg.Pool,
  eventId: string,
  jobId: string
): Promise<StatusReportRecord | null> {
  const result = await pool.query<ReportRow>(
    `SELECT id, event_id, job_id, requested_by, content, summary, generated_at, created_at
     FROM event_status_reports
     WHERE event_id = $1 AND job_id = $2
     ORDER BY generated_at DESC
     LIMIT 1`,
    [eventId, jobId]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}
