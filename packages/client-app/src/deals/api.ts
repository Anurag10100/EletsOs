import { apiClient } from '../api/client';

export type DealStage =
  | 'prospecting'
  | 'qualified'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'lost';

export interface DealSummary {
  id: string;
  name: string;
  eventId: string | null;
  eventTitle: string | null;
  organizationId: string | null;
  organizationName: string | null;
  stage: DealStage;
  amount: string | null;
  ownerId: string | null;
  ownerName: string | null;
  lastActivityAt: string;
  closedAt: string | null;
  stale: boolean;
  hasOpenConflict: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DealSyncConflict {
  id: string;
  dealId: string;
  fieldName: string;
  localValue: unknown;
  remoteValue: unknown;
  status: 'open' | 'resolved';
}

export const PIPELINE_STAGES: DealStage[] = [
  'prospecting',
  'qualified',
  'proposal',
  'negotiation',
];

export const STAGE_LABELS: Record<DealStage, string> = {
  prospecting: 'Prospecting',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
};

export async function listPipelineDeals(filters: {
  eventId?: string;
  ownerId?: string;
  stage?: DealStage;
  amountMin?: number;
  amountMax?: number;
  includeClosed?: boolean;
}): Promise<{ stages: DealStage[]; deals: DealSummary[]; staleDays: number }> {
  const params = new URLSearchParams();
  if (filters.eventId) params.set('eventId', filters.eventId);
  if (filters.ownerId) params.set('ownerId', filters.ownerId);
  if (filters.stage) params.set('stage', filters.stage);
  if (filters.amountMin !== undefined) params.set('amountMin', String(filters.amountMin));
  if (filters.amountMax !== undefined) params.set('amountMax', String(filters.amountMax));
  if (filters.includeClosed) params.set('includeClosed', 'true');

  const query = params.toString();
  return apiClient.request(`/api/v1/deals/pipeline${query ? `?${query}` : ''}`);
}

export async function getDeal(id: string): Promise<{
  deal: DealSummary;
  conflicts: DealSyncConflict[];
}> {
  return apiClient.request(`/api/v1/deals/${id}`);
}

export async function createDeal(input: {
  name: string;
  eventId: string;
  organizationId: string;
  stage: DealStage;
  amount?: number | null;
  ownerId?: string;
}): Promise<{ deal: DealSummary }> {
  return apiClient.request('/api/v1/deals', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateDealStage(
  id: string,
  stage: DealStage
): Promise<{ deal: DealSummary }> {
  return apiClient.request(`/api/v1/deals/${id}/stage`, {
    method: 'PATCH',
    body: JSON.stringify({ stage }),
  });
}

export async function resolveDealConflict(
  dealId: string,
  conflictId: string,
  choice: 'local' | 'remote'
): Promise<{ conflict: DealSyncConflict; deal: DealSummary }> {
  return apiClient.request(`/api/v1/deals/${dealId}/conflicts/${conflictId}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ choice }),
  });
}

export async function listActiveEvents(): Promise<
  Array<{ id: string; title: string; vertical: string | null; eventDate: string | null }>
> {
  const response = await apiClient.request<{
    events: Array<{ id: string; title: string; vertical: string | null; eventDate: string | null }>;
  }>('/api/v1/events');
  return response.events;
}

export async function listSponsorOrganizations(): Promise<
  Array<{ id: string; name: string; sector: string | null }>
> {
  const response = await apiClient.request<{
    items: Array<{ id: string; name: string; sector?: string | null }>;
  }>('/api/v1/graph/organizations?page=1&pageSize=100');
  return response.items.map((org) => ({
    id: org.id,
    name: org.name,
    sector: org.sector ?? null,
  }));
}
