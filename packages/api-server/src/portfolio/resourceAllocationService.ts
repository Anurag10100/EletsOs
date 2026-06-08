import type { Redis } from 'ioredis';
import type pg from 'pg';
import type { TaskStatus } from '../apm/types.js';

const RESOURCES_CACHE_KEY = 'portfolio:resources';
const DEFAULT_CACHE_TTL_SECONDS = 60;
const DEFAULT_OVERCOMMITMENT_THRESHOLD = 12;

export interface ResourceEventLoad {
  eventId: string;
  eventTitle: string;
  openTaskCount: number;
}

export interface ResourceMemberView {
  userId: string;
  displayName: string;
  totalOpenTasks: number;
  events: ResourceEventLoad[];
  overCommitted: boolean;
}

export interface ResourceAllocationView {
  members: ResourceMemberView[];
  overCommitmentThreshold: number;
  refreshedAt: string;
}

export interface AssignedTaskView {
  id: string;
  eventId: string;
  eventTitle: string;
  title: string;
  status: TaskStatus;
  dueDate: string | null;
  overdue: boolean;
}

function isOverdue(dueDate: string | null, status: TaskStatus): boolean {
  if (!dueDate || status === 'done') {
    return false;
  }
  const today = new Date().toISOString().slice(0, 10);
  return dueDate < today;
}

async function queryResourceAllocation(
  pool: pg.Pool,
  overCommitmentThreshold: number
): Promise<ResourceAllocationView> {
  const result = await pool.query<{
    user_id: string;
    display_name: string;
    event_id: string;
    event_title: string;
    open_task_count: string;
  }>(
    `SELECT u.id AS user_id,
            u.display_name,
            e.id AS event_id,
            e.title AS event_title,
            count(t.id)::text AS open_task_count
     FROM users u
     INNER JOIN tasks t ON t.assignee_id = u.id
     INNER JOIN events e ON e.id = t.event_id
     WHERE e.status = 'active'
       AND t.status <> 'done'
     GROUP BY u.id, u.display_name, e.id, e.title
     ORDER BY u.display_name ASC, e.title ASC`
  );

  const byUser = new Map<string, ResourceMemberView>();

  for (const row of result.rows) {
    const existing = byUser.get(row.user_id) ?? {
      userId: row.user_id,
      displayName: row.display_name,
      totalOpenTasks: 0,
      events: [],
      overCommitted: false,
    };
    const openTaskCount = Number(row.open_task_count);
    existing.totalOpenTasks += openTaskCount;
    existing.events.push({
      eventId: row.event_id,
      eventTitle: row.event_title,
      openTaskCount,
    });
    byUser.set(row.user_id, existing);
  }

  const members = [...byUser.values()].map((member) => ({
    ...member,
    overCommitted: member.totalOpenTasks > overCommitmentThreshold,
  }));

  return {
    members,
    overCommitmentThreshold,
    refreshedAt: new Date().toISOString(),
  };
}

export async function getResourceAllocation(
  pool: pg.Pool,
  redisCache: Redis,
  options: { cacheTtlSeconds?: number; overCommitmentThreshold?: number } = {}
): Promise<ResourceAllocationView> {
  const cacheTtlSeconds = options.cacheTtlSeconds ?? DEFAULT_CACHE_TTL_SECONDS;
  const overCommitmentThreshold =
    options.overCommitmentThreshold ?? DEFAULT_OVERCOMMITMENT_THRESHOLD;

  const cached = await redisCache.get(RESOURCES_CACHE_KEY);
  if (cached) {
    return JSON.parse(cached) as ResourceAllocationView;
  }

  const allocation = await queryResourceAllocation(pool, overCommitmentThreshold);
  await redisCache.setex(RESOURCES_CACHE_KEY, cacheTtlSeconds, JSON.stringify(allocation));
  return allocation;
}

export async function refreshResourceAllocationCache(
  pool: pg.Pool,
  redisCache: Redis,
  options: { cacheTtlSeconds?: number; overCommitmentThreshold?: number } = {}
): Promise<ResourceAllocationView> {
  await redisCache.del(RESOURCES_CACHE_KEY);
  return getResourceAllocation(pool, redisCache, options);
}

export async function invalidateResourceAllocationCache(redisCache: Redis): Promise<void> {
  await redisCache.del(RESOURCES_CACHE_KEY);
}

export async function listAssignedTasksForUser(
  pool: pg.Pool,
  userId: string
): Promise<AssignedTaskView[]> {
  const result = await pool.query<{
    id: string;
    event_id: string;
    event_title: string;
    title: string;
    status: string;
    due_date: string | null;
  }>(
    `SELECT t.id,
            t.event_id,
            e.title AS event_title,
            t.title,
            t.status,
            t.due_date
     FROM tasks t
     INNER JOIN events e ON e.id = t.event_id
     WHERE t.assignee_id = $1
       AND e.status = 'active'
       AND t.status <> 'done'
     ORDER BY t.due_date NULLS LAST, t.created_at ASC`,
    [userId]
  );

  return result.rows.map((row) => {
    const status = row.status as TaskStatus;
    return {
      id: row.id,
      eventId: row.event_id,
      eventTitle: row.event_title,
      title: row.title,
      status,
      dueDate: row.due_date,
      overdue: isOverdue(row.due_date, status),
    };
  });
}
