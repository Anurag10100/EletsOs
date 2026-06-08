import type { Redis } from 'ioredis';
import type pg from 'pg';
import { getEventById } from '../events/eventRepository.js';
import { publishWorkspaceEvent } from './workspaceEventPublisher.js';
import { publishRiskFlagCreated, publishRiskFlagResolved } from './riskEventPublisher.js';
import {
  createRiskFlag,
  findOpenRiskFlagForMilestone,
  findOpenRiskFlagForTask,
  listOpenRiskFlagsForEvent,
  resolveRiskFlag,
} from './riskFlagRepository.js';

export interface RiskDetectionOptions {
  reescalationIntervalMs?: number;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

async function emitCreated(
  redisCache: Redis,
  flag: Awaited<ReturnType<typeof createRiskFlag>>
) {
  await publishRiskFlagCreated(redisCache, {
    type: 'RiskFlagCreated',
    riskFlagId: flag.id,
    eventId: flag.eventId,
    taskId: flag.taskId,
    milestoneId: flag.milestoneId,
    severity: flag.severity,
    reason: flag.reason,
    at: new Date().toISOString(),
  });
  await publishWorkspaceEvent(redisCache, {
    type: 'TaskUpdated',
    eventId: flag.eventId,
    taskId: flag.taskId ?? flag.milestoneId ?? flag.id,
    at: new Date().toISOString(),
  });
}

async function emitResolved(redisCache: Redis, flagId: string, eventId: string) {
  await publishRiskFlagResolved(redisCache, {
    type: 'RiskFlagResolved',
    riskFlagId: flagId,
    eventId,
    at: new Date().toISOString(),
  });
  await publishWorkspaceEvent(redisCache, {
    type: 'TaskUpdated',
    eventId,
    taskId: flagId,
    at: new Date().toISOString(),
  });
}

export async function evaluateEventRisks(
  pool: pg.Pool,
  redisCache: Redis,
  eventId: string
): Promise<{ created: number; resolved: number }> {
  const event = await getEventById(pool, eventId);
  if (!event || event.status !== 'active') {
    return { created: 0, resolved: 0 };
  }

  let created = 0;
  let resolved = 0;
  const today = todayIso();

  const overdueTasks = await pool.query<{
    id: string;
    title: string;
    due_date: string;
    status: string;
    assignee_id: string | null;
  }>(
    `SELECT id, title, due_date, status, assignee_id
     FROM tasks
     WHERE event_id = $1
       AND due_date IS NOT NULL
       AND due_date < $2::date
       AND status <> 'done'`,
    [eventId, today]
  );

  for (const task of overdueTasks.rows) {
    const existing = await findOpenRiskFlagForTask(pool, eventId, task.id);
    if (!existing) {
      const flag = await createRiskFlag(pool, {
        eventId,
        taskId: task.id,
        severity: 'high',
        reason: `Task "${task.title}" is overdue (due ${task.due_date}).`,
      });
      await emitCreated(redisCache, flag);
      created += 1;
    }
  }

  const blockedTasks = await pool.query<{
    id: string;
    title: string;
    due_date: string | null;
  }>(
    `SELECT t.id, t.title, t.due_date
     FROM tasks t
     WHERE t.event_id = $1
       AND t.status <> 'done'
       AND EXISTS (
         SELECT 1
         FROM task_dependencies td
         INNER JOIN tasks blocker ON blocker.id = td.depends_on_task_id
         WHERE td.task_id = t.id AND blocker.status <> 'done'
       )`,
    [eventId]
  );

  for (const task of blockedTasks.rows) {
    if (task.due_date && task.due_date <= today) {
      const existing = await findOpenRiskFlagForTask(pool, eventId, task.id);
      if (!existing) {
        const flag = await createRiskFlag(pool, {
          eventId,
          taskId: task.id,
          severity: 'medium',
          reason: `Task "${task.title}" is blocked by incomplete dependencies and is past due.`,
        });
        await emitCreated(redisCache, flag);
        created += 1;
      }
    }
  }

  const milestones = await pool.query<{
    id: string;
    title: string;
    due_date: string | null;
    task_count: string;
    completed_count: string;
  }>(
    `SELECT m.id, m.title, m.due_date,
            count(t.id)::text AS task_count,
            count(t.id) FILTER (WHERE t.status = 'done')::text AS completed_count
     FROM milestones m
     LEFT JOIN tasks t ON t.milestone_id = m.id
     WHERE m.event_id = $1
     GROUP BY m.id`,
    [eventId]
  );

  for (const milestone of milestones.rows) {
    const taskCount = Number(milestone.task_count);
    const completedCount = Number(milestone.completed_count);
    if (!milestone.due_date || taskCount === 0) {
      continue;
    }
    const atRisk = milestone.due_date <= today && completedCount < taskCount;
    if (!atRisk) {
      continue;
    }
    const existing = await findOpenRiskFlagForMilestone(pool, eventId, milestone.id);
    if (!existing) {
      const flag = await createRiskFlag(pool, {
        eventId,
        milestoneId: milestone.id,
        severity: 'high',
        reason: `Milestone "${milestone.title}" is at risk — ${completedCount}/${taskCount} tasks complete before ${milestone.due_date}.`,
      });
      await emitCreated(redisCache, flag);
      created += 1;
    }
  }

  const openFlags = await listOpenRiskFlagsForEvent(pool, eventId);
  for (const flag of openFlags) {
    let stillOpen = true;

    if (flag.taskId) {
      const taskResult = await pool.query<{ status: string; due_date: string | null }>(
        `SELECT status, due_date FROM tasks WHERE id = $1`,
        [flag.taskId]
      );
      const task = taskResult.rows[0];
      if (!task) {
        stillOpen = false;
      } else if (task.status === 'done') {
        stillOpen = false;
      } else if (flag.reason.includes('overdue') && task.due_date && task.due_date >= today) {
        stillOpen = false;
      } else if (flag.reason.includes('blocked')) {
        const blocked = await pool.query(
          `SELECT 1
           FROM task_dependencies td
           INNER JOIN tasks blocker ON blocker.id = td.depends_on_task_id
           WHERE td.task_id = $1 AND blocker.status <> 'done'
           LIMIT 1`,
          [flag.taskId]
        );
        if (blocked.rows.length === 0 || (task.due_date && task.due_date > today)) {
          stillOpen = false;
        }
      }
    }

    if (flag.milestoneId) {
      const milestoneResult = await pool.query<{
        due_date: string | null;
        task_count: string;
        completed_count: string;
      }>(
        `SELECT m.due_date,
                count(t.id)::text AS task_count,
                count(t.id) FILTER (WHERE t.status = 'done')::text AS completed_count
         FROM milestones m
         LEFT JOIN tasks t ON t.milestone_id = m.id
         WHERE m.id = $1
         GROUP BY m.due_date`,
        [flag.milestoneId]
      );
      const milestone = milestoneResult.rows[0];
      if (!milestone) {
        stillOpen = false;
      } else {
        const taskCount = Number(milestone.task_count);
        const completedCount = Number(milestone.completed_count);
        if (taskCount === 0 || completedCount >= taskCount) {
          stillOpen = false;
        } else if (milestone.due_date && milestone.due_date > today) {
          stillOpen = false;
        }
      }
    }

    if (!stillOpen) {
      const resolvedFlag = await resolveRiskFlag(pool, flag.id);
      if (resolvedFlag) {
        await emitResolved(redisCache, flag.id, eventId);
        resolved += 1;
      }
    }
  }

  return { created, resolved };
}

export async function runRiskDetectionForAllActiveEvents(
  pool: pg.Pool,
  redisCache: Redis
): Promise<{ eventsScanned: number; created: number; resolved: number }> {
  const events = await pool.query<{ id: string }>(
    `SELECT id FROM events WHERE status = 'active'`
  );

  let created = 0;
  let resolved = 0;
  for (const event of events.rows) {
    const outcome = await evaluateEventRisks(pool, redisCache, event.id);
    created += outcome.created;
    resolved += outcome.resolved;
  }

  return { eventsScanned: events.rows.length, created, resolved };
}
