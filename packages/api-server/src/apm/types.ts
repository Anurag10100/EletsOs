import type { EventDraftSectionKey } from '../events/types.js';

export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done';

export interface TaskRecord {
  id: string;
  eventId: string;
  title: string;
  description: string | null;
  milestoneId: string | null;
  milestoneTitle: string | null;
  dueDate: string | null;
  status: TaskStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  generatedBySystem: boolean;
  dependencyIds: string[];
  blockedByIncomplete: boolean;
  overdue: boolean;
}

export interface MilestoneSummary {
  id: string;
  title: string;
  status: 'upcoming' | 'in_progress' | 'complete' | 'at_risk';
  dueDate: string | null;
  taskCount: number;
  completedCount: number;
}

export interface GeneratedTask {
  id: string;
  title: string;
  description: string | null;
  milestoneId: string | null;
  milestoneTitle: string | null;
  dueDate: string | null;
  status: TaskStatus;
  generatedBySystem?: boolean;
}

export interface TaskGenerationResult {
  eventId: string;
  tasks: GeneratedTask[];
  milestonesCreated: number;
}

export interface PlanSectionsInput {
  commercial_plan?: { content: string } | null;
  programme_plan?: { content: string } | null;
  stakeholder_map?: { content: string } | null;
}

export interface EventWorkspaceView {
  eventId: string;
  milestones: MilestoneSummary[];
  tasks: TaskRecord[];
}

export const TASK_SOURCE_SECTIONS: EventDraftSectionKey[] = [
  'commercial_plan',
  'programme_plan',
  'stakeholder_map',
];
