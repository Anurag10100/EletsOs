import type { Redis } from 'ioredis';
import type pg from 'pg';
import { findUserById } from '../auth/userRepository.js';
import { getEventById } from '../events/eventRepository.js';
import { getEventDraftById } from '../events/eventDraftRepository.js';
import { publishNotification } from '../notifications/notificationService.js';
import { wouldCreateCircularDependency } from './dependencyValidation.js';
import { generateFromPlan } from './taskGeneratorService.js';
import {
  addTaskDependency,
  countTasksForEvent,
  createManualTaskRecord,
  deleteTask,
  getTaskById,
  listTaskDependents,
  updateTask,
  type CreateManualTaskInput,
} from './taskRepository.js';
import type { TaskRecord, TaskStatus } from './types.js';
import { evaluateEventRisks } from './riskDetectionService.js';
import { publishWorkspaceEvent } from './workspaceEventPublisher.js';

export type { CreateManualTaskInput };

export class TaskDependencyError extends Error {
  readonly code = 'CIRCULAR_DEPENDENCY';
  constructor(message: string) {
    super(message);
    this.name = 'TaskDependencyError';
  }
}

export class TaskDeletionBlockedError extends Error {
  readonly code = 'DEPENDENTS_EXIST';
  readonly dependents: Array<{ id: string; title: string }>;

  constructor(dependents: Array<{ id: string; title: string }>) {
    super('Other tasks depend on this task.');
    this.name = 'TaskDeletionBlockedError';
    this.dependents = dependents;
  }
}

async function notifyWorkspaceUpdate(redisCache: Redis, eventId: string, taskId: string) {
  await publishWorkspaceEvent(redisCache, {
    type: 'TaskUpdated',
    eventId,
    taskId,
    at: new Date().toISOString(),
  });
}

async function notifyUnblockedDependents(
  pool: pg.Pool,
  redisCache: Redis,
  eventId: string,
  completedTaskId: string
) {
  const dependents = await listTaskDependents(pool, completedTaskId);
  for (const dependent of dependents) {
    const task = await getTaskById(pool, eventId, dependent.id);
    if (!task || task.blockedByIncomplete || !task.assigneeId) {
      continue;
    }
    await publishNotification(pool, redisCache, {
      userId: task.assigneeId,
      type: 'task_unblocked',
      payload: {
        title: task.title,
        message: `Dependencies are complete — "${task.title}" is ready to start.`,
        eventId,
        taskId: task.id,
      },
    });
  }
}

export async function createTaskForEvent(
  pool: pg.Pool,
  redisCache: Redis,
  eventId: string,
  input: CreateManualTaskInput
): Promise<TaskRecord> {
  const task = await createManualTaskRecord(pool, eventId, input);

  if (input.dependencyIds?.length) {
    for (const dependencyId of input.dependencyIds) {
      if (dependencyId === task.id) {
        await deleteTask(pool, eventId, task.id);
        throw new TaskDependencyError('A task cannot depend on itself.');
      }
      const circular = await wouldCreateCircularDependency(pool, task.id, dependencyId);
      if (circular) {
        await deleteTask(pool, eventId, task.id);
        throw new TaskDependencyError(
          'This dependency would create a circular chain. Choose a different blocker task.'
        );
      }
      await addTaskDependency(pool, task.id, dependencyId);
    }
    const refreshed = await getTaskById(pool, eventId, task.id);
    if (!refreshed) {
      throw new Error('Failed to load created task');
    }
    await notifyWorkspaceUpdate(redisCache, eventId, refreshed.id);
    return refreshed;
  }

  await notifyWorkspaceUpdate(redisCache, eventId, task.id);
  return task;
}

export async function updateTaskForEvent(
  pool: pg.Pool,
  redisCache: Redis,
  eventId: string,
  taskId: string,
  input: {
    title?: string;
    description?: string | null;
    milestoneId?: string | null;
    dueDate?: string | null;
    status?: TaskStatus;
    assigneeId?: string | null;
    dependencyIds?: string[];
  }
): Promise<TaskRecord | null> {
  if (input.dependencyIds) {
    for (const dependencyId of input.dependencyIds) {
      const circular = await wouldCreateCircularDependency(pool, taskId, dependencyId);
      if (circular) {
        throw new TaskDependencyError(
          'This dependency would create a circular chain. Choose a different blocker task.'
        );
      }
    }
    await pool.query(`DELETE FROM task_dependencies WHERE task_id = $1`, [taskId]);
    for (const dependencyId of input.dependencyIds) {
      await addTaskDependency(pool, taskId, dependencyId);
    }
  }

  const previous = await getTaskById(pool, eventId, taskId);
  const updated = await updateTask(pool, eventId, taskId, input);
  if (!updated) {
    return null;
  }

  if (input.assigneeId && input.assigneeId !== previous?.assigneeId) {
    await publishNotification(pool, redisCache, {
      userId: input.assigneeId,
      type: 'task_assigned',
      payload: {
        title: updated.title,
        message: `You were assigned "${updated.title}".`,
        eventId,
        taskId: updated.id,
      },
    });
    await publishWorkspaceEvent(redisCache, {
      type: 'TaskAssigned',
      eventId,
      taskId: updated.id,
      assigneeId: input.assigneeId,
      at: new Date().toISOString(),
    });
  }

  if (input.status === 'done' && previous?.status !== 'done') {
    await notifyUnblockedDependents(pool, redisCache, eventId, taskId);
  }

  await notifyWorkspaceUpdate(redisCache, eventId, taskId);
  await evaluateEventRisks(pool, redisCache, eventId);
  return updated;
}

export async function deleteTaskForEvent(
  pool: pg.Pool,
  redisCache: Redis,
  eventId: string,
  taskId: string,
  confirm = false
): Promise<boolean> {
  const dependents = await listTaskDependents(pool, taskId);
  if (dependents.length > 0 && !confirm) {
    throw new TaskDeletionBlockedError(dependents);
  }

  const deleted = await deleteTask(pool, eventId, taskId);
  if (deleted) {
    await notifyWorkspaceUpdate(redisCache, eventId, taskId);
  }
  return deleted;
}

export async function generateTasksForEvent(
  pool: pg.Pool,
  redisCache: Redis,
  eventId: string,
  userId: string
) {
  const existingCount = await countTasksForEvent(pool, eventId);
  if (existingCount > 0) {
    throw new Error('Tasks already exist for this event');
  }

  const event = await getEventById(pool, eventId);
  if (!event?.sourceDraftId) {
    throw new Error('Event has no source draft for task generation');
  }

  const draft = await getEventDraftById(pool, event.sourceDraftId);
  if (!draft) {
    throw new Error('Source event draft not found');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const generation = await generateFromPlan(
      client,
      eventId,
      {
        commercial_plan: draft.sections.commercial_plan,
        programme_plan: draft.sections.programme_plan,
        stakeholder_map: draft.sections.stakeholder_map,
      },
      event.eventDate
    );
    await client.query('COMMIT');

    await publishNotification(pool, redisCache, {
      userId,
      type: 'tasks_generated',
      payload: {
        title: event.title,
        message: `${generation.tasks.length} tasks were generated from the event plan.`,
        eventId,
        taskCount: generation.tasks.length,
      },
    });

    await publishWorkspaceEvent(redisCache, {
      type: 'TasksGenerated',
      eventId,
      taskCount: generation.tasks.length,
      milestonesCreated: generation.milestonesCreated,
      at: new Date().toISOString(),
    });

    return generation;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listAssignees(pool: pg.Pool) {
  const result = await pool.query<{ id: string; display_name: string }>(
    `SELECT id, display_name FROM users WHERE status = 'active' ORDER BY display_name`
  );
  return result.rows.map((row) => ({ id: row.id, displayName: row.display_name }));
}

export async function resolveAssigneeName(pool: pg.Pool, assigneeId: string | null) {
  if (!assigneeId) {
    return null;
  }
  const user = await findUserById(pool, assigneeId);
  return user?.displayName ?? null;
}
