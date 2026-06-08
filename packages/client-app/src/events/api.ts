import { apiClient } from '../api/client';

export type EventDraftSectionKey =
  | 'market_analysis'
  | 'programme_plan'
  | 'stakeholder_map'
  | 'commercial_plan'
  | 'overview';

export type EventDraftStatus = 'pending' | 'ready' | 'activated' | 'discarded';

export interface EventDraftSection {
  content: string;
  sources: string[];
  manuallyEdited: boolean;
  generatedAt: string | null;
}

export interface EventDraftSummary {
  id: string;
  title: string;
  vertical: string;
  geographicFocus: string | null;
  targetDate: string | null;
  status: EventDraftStatus;
  sourceOpportunityId: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EventDraftDetail extends EventDraftSummary {
  context: Record<string, unknown>;
  generationError: string | null;
  sections: Record<EventDraftSectionKey, EventDraftSection | null>;
}

export const EVENT_DRAFT_SECTIONS: EventDraftSectionKey[] = [
  'market_analysis',
  'programme_plan',
  'stakeholder_map',
  'commercial_plan',
  'overview',
];

export const SECTION_LABELS: Record<EventDraftSectionKey, string> = {
  market_analysis: 'Market Analysis',
  programme_plan: 'Programme Plan',
  stakeholder_map: 'Stakeholder Map',
  commercial_plan: 'Commercial Plan',
  overview: 'Overview',
};

export async function listEventDrafts(): Promise<EventDraftSummary[]> {
  const response = await apiClient.request<{ drafts: EventDraftSummary[] }>('/api/v1/events/drafts');
  return response.drafts;
}

export async function getEventDraft(id: string): Promise<EventDraftDetail> {
  const response = await apiClient.request<{ draft: EventDraftDetail }>(`/api/v1/events/drafts/${id}`);
  return response.draft;
}

export async function submitEventBrief(input: {
  title: string;
  vertical: string;
  geographicFocus?: string;
  targetDate?: string;
  opportunityId?: string;
  context?: Record<string, unknown>;
}): Promise<{ draft: EventDraftDetail; jobId: string }> {
  return apiClient.request('/api/v1/events/drafts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateEventDraftSection(
  draftId: string,
  section: EventDraftSectionKey,
  content: string
): Promise<EventDraftDetail> {
  const response = await apiClient.request<{ draft: EventDraftDetail }>(
    `/api/v1/events/drafts/${draftId}/sections/${section}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    }
  );
  return response.draft;
}

export async function regenerateEventDraftSection(
  draftId: string,
  section: EventDraftSectionKey
): Promise<{ jobId: string; status: string }> {
  return apiClient.request(`/api/v1/events/drafts/${draftId}/regenerate/${section}`, {
    method: 'POST',
  });
}

export async function updateEventDraftMetadata(
  draftId: string,
  input: { targetDate?: string; revenueTargets?: number[] }
): Promise<EventDraftDetail> {
  const response = await apiClient.request<{ draft: EventDraftDetail }>(
    `/api/v1/events/drafts/${draftId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    }
  );
  return response.draft;
}

export interface ActivationFieldError {
  field: 'title' | 'targetDate' | 'revenueTargets';
  message: string;
}

export interface ActivateEventDraftResult {
  event: {
    id: string;
    title: string;
    vertical: string | null;
    eventDate: string | null;
    revenueTarget: string | null;
    status: string;
  };
  draft: EventDraftDetail;
  tasksGenerated: {
    count: number;
    milestonesCreated: number;
    tasks: Array<{
      id: string;
      title: string;
      milestoneTitle: string | null;
      dueDate: string | null;
      status: string;
    }>;
  };
}

export async function activateEventDraft(draftId: string): Promise<ActivateEventDraftResult> {
  return apiClient.request(`/api/v1/events/drafts/${draftId}/activate`, { method: 'POST' });
}

export async function discardEventDraft(draftId: string): Promise<void> {
  await apiClient.request(`/api/v1/events/drafts/${draftId}`, {
    method: 'DELETE',
    headers: { 'X-Confirm-Discard': 'true' },
  });
}

export { getEventWorkspace } from '../apm/api';
