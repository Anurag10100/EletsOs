import { apiClient } from '../api/client';

export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done';

export interface WorkspaceTask {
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

export interface WorkspaceMilestone {
  id: string;
  title: string;
  status: string;
  dueDate: string | null;
  taskCount: number;
  completedCount: number;
}

export interface WorkspaceRiskFlag {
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

export interface EventWorkspaceResponse {
  event: {
    id: string;
    title: string;
    vertical: string | null;
    eventDate: string | null;
    revenueTarget: string | null;
    status: string;
  };
  milestones: WorkspaceMilestone[];
  tasks: WorkspaceTask[];
  riskFlags: WorkspaceRiskFlag[];
  assignees: Array<{ id: string; displayName: string }>;
  hasTasks: boolean;
}

export async function getEventWorkspace(eventId: string): Promise<EventWorkspaceResponse> {
  return apiClient.request(`/api/v1/events/${eventId}/workspace`);
}

export async function generateEventTasks(eventId: string) {
  return apiClient.request<{
    tasksGenerated: { count: number; milestonesCreated: number; tasks: WorkspaceTask[] };
  }>(`/api/v1/events/${eventId}/tasks/generate`, { method: 'POST' });
}

export async function createEventTask(
  eventId: string,
  input: {
    title: string;
    description?: string | null;
    milestoneId?: string | null;
    dueDate?: string | null;
    dependencyIds?: string[];
  }
) {
  return apiClient.request<{ task: WorkspaceTask }>(`/api/v1/events/${eventId}/tasks`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateEventTask(
  eventId: string,
  taskId: string,
  input: {
    title?: string;
    status?: TaskStatus;
    assigneeId?: string | null;
    milestoneId?: string | null;
    dueDate?: string | null;
    dependencyIds?: string[];
  }
) {
  return apiClient.request<{ task: WorkspaceTask }>(
    `/api/v1/events/${eventId}/tasks/${taskId}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    }
  );
}

export async function deleteEventTask(eventId: string, taskId: string, confirm = false) {
  await apiClient.request(`/api/v1/events/${eventId}/tasks/${taskId}`, {
    method: 'DELETE',
    headers: confirm ? { 'X-Confirm-Delete': 'true' } : undefined,
  });
}

export async function acknowledgeRiskFlag(eventId: string, flagId: string, note?: string) {
  return apiClient.request<{ riskFlag: WorkspaceRiskFlag }>(
    `/api/v1/events/${eventId}/risk-flags/${flagId}/acknowledge`,
    {
      method: 'PATCH',
      body: JSON.stringify({ note: note ?? null }),
    }
  );
}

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

export async function requestStatusReport(eventId: string): Promise<{ jobId: string }> {
  return apiClient.request(`/api/v1/events/${eventId}/status-report`, { method: 'POST' });
}

export async function listStatusReports(eventId: string): Promise<StatusReportRecord[]> {
  const response = await apiClient.request<{ reports: StatusReportRecord[] }>(
    `/api/v1/events/${eventId}/status-reports`
  );
  return response.reports;
}

export async function getStatusReport(
  eventId: string,
  reportId: string
): Promise<StatusReportRecord> {
  const response = await apiClient.request<{ report: StatusReportRecord }>(
    `/api/v1/events/${eventId}/status-reports/${reportId}`
  );
  return response.report;
}
