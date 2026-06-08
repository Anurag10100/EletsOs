/** Redis pub/sub channel for Event Workspace live updates. */
export const WORKSPACE_EVENTS_CHANNEL = 'eletsos:apm:workspace';

export interface TasksGeneratedEvent {
  type: 'TasksGenerated';
  eventId: string;
  taskCount: number;
  milestonesCreated: number;
  at: string;
}

export interface TaskUpdatedEvent {
  type: 'TaskUpdated';
  eventId: string;
  taskId: string;
  at: string;
}

export interface TaskAssignedEvent {
  type: 'TaskAssigned';
  eventId: string;
  taskId: string;
  assigneeId: string;
  at: string;
}

export interface StatusReportReadyEvent {
  type: 'StatusReportReady';
  eventId: string;
  reportId: string;
  jobId: string;
  at: string;
}

export type WorkspaceLifecycleEvent =
  | TasksGeneratedEvent
  | TaskUpdatedEvent
  | TaskAssignedEvent
  | StatusReportReadyEvent;
