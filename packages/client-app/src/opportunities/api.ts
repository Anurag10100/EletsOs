import { apiClient } from '../api/client';

export type OpportunityStatus = 'active' | 'in_progress' | 'dismissed' | 'acted_on';

export interface OpportunitySignalSummary {
  id: string;
  source: string;
  title: string;
  body: string | null;
  vertical: string | null;
  observedAt: string;
}

export interface OpportunitySummary {
  id: string;
  title: string;
  vertical: string | null;
  summary: string | null;
  confidence: number | null;
  status: OpportunityStatus;
  recommendedAction: string | null;
  resurfacedAt: string | null;
  createdAt: string;
  updatedAt: string;
  signalCount: number;
}

export interface OpportunityDetail extends OpportunitySummary {
  dismissReason: string | null;
  dismissedAt: string | null;
  sourceEventDraftId: string | null;
  signals: OpportunitySignalSummary[];
}

export interface OpportunityListResponse {
  opportunities: OpportunitySummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SignalSourceRecord {
  id: string;
  slug: string;
  displayName: string;
  enabled: boolean;
  healthy: boolean;
  lastError: string | null;
  lastFetchedAt: string | null;
  updatedAt: string;
}

export interface OpportunityListFilters {
  status?: OpportunityStatus | 'all';
  vertical?: string;
  confidenceMin?: number;
  confidenceMax?: number;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: 'recent' | 'confidence';
  page?: number;
  pageSize?: number;
}

function buildQuery(filters: OpportunityListFilters): string {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.vertical) params.set('vertical', filters.vertical);
  if (filters.confidenceMin !== undefined) params.set('confidenceMin', String(filters.confidenceMin));
  if (filters.confidenceMax !== undefined) params.set('confidenceMax', String(filters.confidenceMax));
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.pageSize) params.set('pageSize', String(filters.pageSize));
  const query = params.toString();
  return query ? `?${query}` : '';
}

export async function listOpportunities(
  filters: OpportunityListFilters = {}
): Promise<OpportunityListResponse> {
  return apiClient.request<OpportunityListResponse>(`/api/v1/opportunities${buildQuery(filters)}`);
}

export async function getOpportunity(id: string): Promise<OpportunityDetail> {
  const response = await apiClient.request<{ opportunity: OpportunityDetail }>(
    `/api/v1/opportunities/${id}`
  );
  return response.opportunity;
}

export async function actOnOpportunity(id: string): Promise<{
  opportunity: OpportunityDetail;
  eventDraftId: string;
  jobId: string;
}> {
  return apiClient.request(`/api/v1/opportunities/${id}/act`, { method: 'POST' });
}

export async function dismissOpportunity(
  id: string,
  reason?: string
): Promise<{ opportunity: OpportunityDetail }> {
  return apiClient.request(`/api/v1/opportunities/${id}/dismiss`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function listSignalSources(): Promise<SignalSourceRecord[]> {
  const response = await apiClient.request<{ sources: SignalSourceRecord[] }>(
    '/api/v1/opportunities/signal-sources'
  );
  return response.sources;
}

export async function updateSignalSource(
  id: string,
  enabled: boolean
): Promise<SignalSourceRecord> {
  const response = await apiClient.request<{ source: SignalSourceRecord }>(
    `/api/v1/opportunities/signal-sources/${id}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }
  );
  return response.source;
}
