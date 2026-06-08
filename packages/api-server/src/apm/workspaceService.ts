import type pg from 'pg';
import { listOpenRiskFlagsForEvent } from './riskFlagRepository.js';
import { listMilestonesForEvent, listTasksForEvent } from './taskRepository.js';
import { listAssignees } from './taskService.js';

export async function getEventWorkspaceView(pool: pg.Pool, eventId: string) {
  const [milestones, tasks, riskFlags, assignees] = await Promise.all([
    listMilestonesForEvent(pool, eventId),
    listTasksForEvent(pool, eventId),
    listOpenRiskFlagsForEvent(pool, eventId),
    listAssignees(pool),
  ]);

  return {
    milestones,
    tasks,
    riskFlags,
    assignees,
    hasTasks: tasks.length > 0,
  };
}
