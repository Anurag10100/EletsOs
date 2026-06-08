import type pg from 'pg';
import type { GeneratedTask, MilestoneSummary, TaskRecord, TaskStatus } from './types.js';

export interface CreateManualTaskInput {
  title: string;
  description?: string | null;
  milestoneId?: string | null;
  dueDate?: string | null;
  dependencyIds?: string[];
}

interface TaskRow {
  id: string;
  event_id: string;
  title: string;
  description: string | null;
  milestone_id: string | null;
  milestone_title: string | null;
  due_date: string | null;
  status: string;
  assignee_id: string | null;
  assignee_name: string | null;
  generated_by_system: boolean;
}

export interface CreateMilestoneInput {
  eventId: string;
  title: string;
  dueDate?: string | null;
}

export interface CreateTaskInput {
  eventId: string;
  milestoneId?: string | null;
  title: string;
  description?: string | null;
  dueDate?: string | null;
  generatedBySystem?: boolean;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  milestoneId?: string | null;
  dueDate?: string | null;
  status?: TaskStatus;
  assigneeId?: string | null;
}

function isOverdue(dueDate: string | null, status: TaskStatus): boolean {
  if (!dueDate || status === 'done') {
    return false;
  }
  const today = new Date().toISOString().slice(0, 10);
  return dueDate < today;
}

function mapTaskRow(
  row: TaskRow,
  dependencyIds: string[],
  blockedByIncomplete: boolean
): TaskRecord {
  const status = row.status as TaskStatus;
  return {
    id: row.id,
    eventId: row.event_id,
    title: row.title,
    description: row.description,
    milestoneId: row.milestone_id,
    milestoneTitle: row.milestone_title,
    dueDate: row.due_date,
    status,
    assigneeId: row.assignee_id,
    assigneeName: row.assignee_name,
    generatedBySystem: row.generated_by_system,
    dependencyIds,
    blockedByIncomplete,
    overdue: isOverdue(row.due_date, status),
  };
}

async function loadDependencyMap(pool: pg.Pool, eventId: string) {
  const dependencyResult = await pool.query<{
    task_id: string;
    depends_on_task_id: string;
  }>(
    `SELECT td.task_id, td.depends_on_task_id
     FROM task_dependencies td
     INNER JOIN tasks t ON t.id = td.task_id
     WHERE t.event_id = $1`,
    [eventId]
  );

  const byTask = new Map<string, string[]>();
  for (const row of dependencyResult.rows) {
    const existing = byTask.get(row.task_id) ?? [];
    existing.push(row.depends_on_task_id);
    byTask.set(row.task_id, existing);
  }
  return byTask;
}

async function loadTaskStatusMap(pool: pg.Pool, eventId: string) {
  const result = await pool.query<{ id: string; status: string }>(
    `SELECT id, status FROM tasks WHERE event_id = $1`,
    [eventId]
  );
  return new Map(result.rows.map((row) => [row.id, row.status as TaskStatus]));
}

function isBlocked(dependencyIds: string[], statusMap: Map<string, TaskStatus>): boolean {
  return dependencyIds.some((depId) => statusMap.get(depId) !== 'done');
}

export async function createMilestone(
  client: pg.PoolClient,
  input: CreateMilestoneInput
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO milestones (event_id, title, due_date, status)
     VALUES ($1, $2, $3, 'upcoming')
     RETURNING id`,
    [input.eventId, input.title, input.dueDate ?? null]
  );
  return result.rows[0]!.id;
}

export async function createTask(client: pg.PoolClient, input: CreateTaskInput): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO tasks (event_id, milestone_id, title, description, due_date, status, generated_by_system)
     VALUES ($1, $2, $3, $4, $5, 'todo', $6)
     RETURNING id`,
    [
      input.eventId,
      input.milestoneId ?? null,
      input.title,
      input.description ?? null,
      input.dueDate ?? null,
      input.generatedBySystem ?? false,
    ]
  );
  return result.rows[0]!.id;
}

export async function countTasksForEvent(pool: pg.Pool, eventId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM tasks WHERE event_id = $1`,
    [eventId]
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function listMilestonesForEvent(
  pool: pg.Pool,
  eventId: string
): Promise<MilestoneSummary[]> {
  const result = await pool.query<{
    id: string;
    title: string;
    status: string;
    due_date: string | null;
    task_count: string;
    completed_count: string;
  }>(
    `SELECT m.id,
            m.title,
            m.status,
            m.due_date,
            count(t.id)::text AS task_count,
            count(t.id) FILTER (WHERE t.status = 'done')::text AS completed_count
     FROM milestones m
     LEFT JOIN tasks t ON t.milestone_id = m.id
     WHERE m.event_id = $1
     GROUP BY m.id
     ORDER BY m.created_at ASC`,
    [eventId]
  );

  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status as MilestoneSummary['status'],
    dueDate: row.due_date,
    taskCount: Number(row.task_count),
    completedCount: Number(row.completed_count),
  }));
}

export async function listTasksForEvent(pool: pg.Pool, eventId: string): Promise<TaskRecord[]> {
  const [result, dependencyMap, statusMap] = await Promise.all([
    pool.query<TaskRow>(
      `SELECT t.id, t.event_id, t.title, t.description, t.milestone_id, m.title AS milestone_title,
              t.due_date, t.status, t.assignee_id, u.display_name AS assignee_name, t.generated_by_system
       FROM tasks t
       LEFT JOIN milestones m ON m.id = t.milestone_id
       LEFT JOIN users u ON u.id = t.assignee_id
       WHERE t.event_id = $1
       ORDER BY t.created_at ASC`,
      [eventId]
    ),
    loadDependencyMap(pool, eventId),
    loadTaskStatusMap(pool, eventId),
  ]);

  return result.rows.map((row) => {
    const dependencyIds = dependencyMap.get(row.id) ?? [];
    return mapTaskRow(row, dependencyIds, isBlocked(dependencyIds, statusMap));
  });
}

export async function getTaskById(
  pool: pg.Pool,
  eventId: string,
  taskId: string
): Promise<TaskRecord | null> {
  const tasks = await listTasksForEvent(pool, eventId);
  return tasks.find((task) => task.id === taskId) ?? null;
}

export async function updateTask(
  pool: pg.Pool,
  eventId: string,
  taskId: string,
  input: UpdateTaskInput
): Promise<TaskRecord | null> {
  const fields: string[] = [];
  const values: unknown[] = [eventId, taskId];
  let index = 3;

  if (input.title !== undefined) {
    fields.push(`title = $${index++}`);
    values.push(input.title);
  }
  if (input.description !== undefined) {
    fields.push(`description = $${index++}`);
    values.push(input.description);
  }
  if (input.milestoneId !== undefined) {
    fields.push(`milestone_id = $${index++}`);
    values.push(input.milestoneId);
  }
  if (input.dueDate !== undefined) {
    fields.push(`due_date = $${index++}`);
    values.push(input.dueDate);
  }
  if (input.status !== undefined) {
    fields.push(`status = $${index++}`);
    values.push(input.status);
  }
  if (input.assigneeId !== undefined) {
    fields.push(`assignee_id = $${index++}`);
    values.push(input.assigneeId);
  }

  if (fields.length === 0) {
    return getTaskById(pool, eventId, taskId);
  }

  fields.push('last_activity_at = now()');

  const result = await pool.query(
    `UPDATE tasks
     SET ${fields.join(', ')}
     WHERE event_id = $1 AND id = $2`,
    values
  );

  if ((result.rowCount ?? 0) === 0) {
    return null;
  }

  return getTaskById(pool, eventId, taskId);
}

export async function listTaskDependents(pool: pg.Pool, taskId: string) {
  const result = await pool.query<{ id: string; title: string }>(
    `SELECT t.id, t.title
     FROM task_dependencies td
     INNER JOIN tasks t ON t.id = td.task_id
     WHERE td.depends_on_task_id = $1`,
    [taskId]
  );
  return result.rows;
}

export async function deleteTask(pool: pg.Pool, eventId: string, taskId: string): Promise<boolean> {
  await pool.query(`DELETE FROM task_dependencies WHERE task_id = $1 OR depends_on_task_id = $1`, [
    taskId,
  ]);
  const result = await pool.query(`DELETE FROM tasks WHERE event_id = $1 AND id = $2`, [
    eventId,
    taskId,
  ]);
  return (result.rowCount ?? 0) > 0;
}

export async function addTaskDependency(
  pool: pg.Pool,
  taskId: string,
  dependsOnTaskId: string
): Promise<void> {
  await pool.query(
    `INSERT INTO task_dependencies (task_id, depends_on_task_id)
     VALUES ($1, $2)
     ON CONFLICT (task_id, depends_on_task_id) DO NOTHING`,
    [taskId, dependsOnTaskId]
  );
}

export async function createManualTaskRecord(
  pool: pg.Pool,
  eventId: string,
  input: CreateManualTaskInput
): Promise<TaskRecord> {
  const client = await pool.connect();
  try {
    const taskId = await createTask(client, {
      eventId,
      milestoneId: input.milestoneId ?? null,
      title: input.title,
      description: input.description ?? null,
      dueDate: input.dueDate ?? null,
      generatedBySystem: false,
    });
    const task = await getTaskById(pool, eventId, taskId);
    if (!task) {
      throw new Error('Failed to load created task');
    }
    return task;
  } finally {
    client.release();
  }
}

/** @deprecated use listTasksForEvent — kept for activation summaries */
export async function listTasksForEventLegacy(
  pool: pg.Pool,
  eventId: string
): Promise<GeneratedTask[]> {
  const tasks = await listTasksForEvent(pool, eventId);
  return tasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    milestoneId: task.milestoneId,
    milestoneTitle: task.milestoneTitle,
    dueDate: task.dueDate,
    status: task.status,
    generatedBySystem: task.generatedBySystem,
  }));
}
