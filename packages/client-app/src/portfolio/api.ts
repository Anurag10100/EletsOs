import { apiClient } from '../api/client';

export interface PortfolioEventCard {
  eventId: string;
  title: string;
  eventDate: string | null;
  revenueTarget: number | null;
  weightedForecast: number | null;
  gapToTarget: number | null;
  pipelinePercent: number | null;
  taskCompletionPercent: number;
  tasksCompleted: number;
  tasksTotal: number;
  activeRiskFlags: number;
  highestRiskSeverity: 'low' | 'medium' | 'high' | null;
  atRiskRevenue: boolean;
}

export interface PortfolioDashboardView {
  events: PortfolioEventCard[];
  refreshedAt: string;
}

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
  status: string;
  dueDate: string | null;
  overdue: boolean;
}

export async function getPortfolioDashboard(): Promise<PortfolioDashboardView> {
  const response = await apiClient.request<{ dashboard: PortfolioDashboardView }>(
    '/api/v1/portfolio/dashboard'
  );
  return response.dashboard;
}

export async function getResourceAllocation(): Promise<ResourceAllocationView> {
  const response = await apiClient.request<{ resources: ResourceAllocationView }>(
    '/api/v1/portfolio/resources'
  );
  return response.resources;
}

export async function getMemberAssignedTasks(userId: string): Promise<AssignedTaskView[]> {
  const response = await apiClient.request<{ tasks: AssignedTaskView[] }>(
    `/api/v1/portfolio/resources/${userId}/tasks`
  );
  return response.tasks;
}

export interface BriefingActionItem {
  label: string;
  link: string;
  entityType: 'event' | 'opportunity' | 'deal' | 'recommendation';
  entityId: string;
}

export interface BriefingRecord {
  id: string;
  type: 'scheduled' | 'on_demand';
  content: string;
  actionItems: BriefingActionItem[];
  generatedAt: string;
}

export interface RecommendationRecord {
  id: string;
  title: string;
  rationale: string | null;
  supportingData: Record<string, unknown>;
  status: 'active' | 'dismissed' | 'acted_on';
  createdAt: string;
}

export async function listBriefings(): Promise<BriefingRecord[]> {
  const response = await apiClient.request<{ briefings: BriefingRecord[] }>('/api/v1/briefings');
  return response.briefings;
}

export async function getBriefing(id: string): Promise<BriefingRecord> {
  const response = await apiClient.request<{ briefing: BriefingRecord }>(`/api/v1/briefings/${id}`);
  return response.briefing;
}

export async function generateBriefing(): Promise<{ jobId: string }> {
  return apiClient.request('/api/v1/briefings/generate', { method: 'POST' });
}

export async function listRecommendations(): Promise<RecommendationRecord[]> {
  const response = await apiClient.request<{ recommendations: RecommendationRecord[] }>(
    '/api/v1/recommendations'
  );
  return response.recommendations;
}

export async function dismissRecommendation(id: string): Promise<RecommendationRecord> {
  const response = await apiClient.request<{ recommendation: RecommendationRecord }>(
    `/api/v1/recommendations/${id}/dismiss`,
    { method: 'POST' }
  );
  return response.recommendation;
}

export async function actOnRecommendation(
  id: string
): Promise<{ recommendation: RecommendationRecord; eventDraftId: string; jobId: string }> {
  return apiClient.request(`/api/v1/recommendations/${id}/act`, { method: 'POST' });
}
