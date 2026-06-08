import { apiClient } from '../api/client';

export type MemoryContentType =
  | 'document'
  | 'email'
  | 'message'
  | 'audio'
  | 'video'
  | 'note';

export type MemoryProcessingStatus = 'pending' | 'processing' | 'ready' | 'failed';

export type MemorySortBy = 'recent' | 'content_type' | 'content_date';

export interface MemoryItemLink {
  id: string;
  entityId: string;
  entityType: 'person' | 'organization' | 'event';
  entityName: string | null;
  confirmed: boolean;
  createdAt: string;
}

export interface MemoryItemSummary {
  id: string;
  title: string;
  contentType: MemoryContentType;
  source: string;
  contentAt: string | null;
  processingStatus: MemoryProcessingStatus;
  createdAt: string;
  updatedAt: string;
  links: MemoryItemLink[];
}

export interface MemoryItemDetail extends MemoryItemSummary {
  content: string | null;
  transcript: string | null;
  summary: string | null;
  sourceExternalId: string | null;
  filePath: string | null;
  uploadedBy: string | null;
}

export interface MemoryListResponse {
  items: MemoryItemSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MemoryListFilters {
  q?: string;
  contentType?: MemoryContentType;
  source?: string;
  entityId?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: MemorySortBy;
  page?: number;
  pageSize?: number;
}

function buildQuery(filters: MemoryListFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.contentType) params.set('contentType', filters.contentType);
  if (filters.source) params.set('source', filters.source);
  if (filters.entityId) params.set('entityId', filters.entityId);
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.pageSize) params.set('pageSize', String(filters.pageSize));
  const query = params.toString();
  return query ? `?${query}` : '';
}

export async function listMemoryItems(filters: MemoryListFilters = {}): Promise<MemoryListResponse> {
  return apiClient.request<MemoryListResponse>(`/api/v1/memory/items${buildQuery(filters)}`);
}

export async function getMemoryItem(id: string): Promise<MemoryItemDetail> {
  const response = await apiClient.request<{ item: MemoryItemDetail }>(`/api/v1/memory/items/${id}`);
  return response.item;
}

export async function uploadMemoryItem(input: {
  file: File;
  title: string;
  contentType: MemoryContentType;
  contentAt?: string;
  entityLinks?: Array<{ entityId: string; entityType: MemoryItemLink['entityType'] }>;
}): Promise<MemoryItemDetail> {
  const formData = new FormData();
  formData.append('file', input.file);
  formData.append(
    'metadata',
    JSON.stringify({
      title: input.title,
      contentType: input.contentType,
      contentAt: input.contentAt,
      entityLinks: input.entityLinks,
    })
  );

  const response = await apiClient.request<{ item: MemoryItemDetail }>('/api/v1/memory/items', {
    method: 'POST',
    body: formData,
  });
  return response.item;
}

export async function confirmMemoryLink(memoryItemId: string, entityId: string): Promise<MemoryItemDetail> {
  const response = await apiClient.request<{ item: MemoryItemDetail }>(
    `/api/v1/memory/items/${memoryItemId}/links/${entityId}/confirm`,
    { method: 'POST' }
  );
  return response.item;
}

export async function removeMemoryLink(memoryItemId: string, entityId: string): Promise<MemoryItemDetail> {
  const response = await apiClient.request<{ item: MemoryItemDetail }>(
    `/api/v1/memory/items/${memoryItemId}/links/${entityId}`,
    { method: 'DELETE' }
  );
  return response.item;
}

export async function listEntityMemoryItems(entityId: string): Promise<
  Array<{ memoryItemId: string; title: string; contentType: string; confirmed: boolean }>
> {
  const response = await apiClient.request<{
    items: Array<{ memoryItemId: string; title: string; contentType: string; confirmed: boolean }>;
  }>(`/api/v1/memory/entities/${entityId}/items`);
  return response.items;
}

export async function retryMemoryItemProcessing(id: string): Promise<MemoryItemDetail> {
  const response = await apiClient.request<{ item: MemoryItemDetail }>(
    `/api/v1/memory/items/${id}/retry`,
    { method: 'POST' }
  );
  return response.item;
}

export async function listMemoryContentTypes(): Promise<MemoryContentType[]> {
  const response = await apiClient.request<{ contentTypes: MemoryContentType[] }>(
    '/api/v1/memory/content-types'
  );
  return response.contentTypes;
}

export interface KnowledgeQueryCitation {
  memoryItemId: string;
  title: string;
  score: number;
}

export interface KnowledgeQueryResult {
  mode: 'sync' | 'async';
  jobId?: string;
  sessionId: string;
  answer?: string;
  citations: KnowledgeQueryCitation[];
  empty: boolean;
  ambiguous: boolean;
  model?: string;
  provider?: string;
}

export async function submitKnowledgeQuery(input: {
  query: string;
  sessionId?: string;
}): Promise<KnowledgeQueryResult> {
  const response = await apiClient.request<{ result: KnowledgeQueryResult }>('/api/v1/memory/query', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return response.result;
}
