import { apiClient, ApiError } from '../api/client';
import type {
  DirectoryRecord,
  DirectorySearchFilters,
  DirectorySearchResult,
  DuplicateCandidate,
  DuplicateComparison,
  EventNode,
  FieldSource,
  GraphNodeDetail,
  GraphRelationshipKind,
  OrganizationNode,
  PaginatedDirectory,
  PersonNode,
  TopicNode,
} from './types';
import { GraphApiError } from './types';

async function graphRequest<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await apiClient.request<T>(path, init);
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const details = error.details as
        | { candidates?: Array<{ id: string; name: string; email: string | null }> }
        | undefined;
      throw new GraphApiError(error.code, error.message, details?.candidates);
    }
    throw error;
  }
}

function filtersToQuery(filters: DirectorySearchFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) {
      params.set(key, value);
    }
  }
  return params.toString();
}

export async function searchDirectory(
  filters: DirectorySearchFilters
): Promise<DirectorySearchResult[]> {
  const query = filtersToQuery(filters);
  const body = await graphRequest<{ results: DirectorySearchResult[] }>(
    `/api/v1/graph/search${query ? `?${query}` : ''}`
  );
  return body.results;
}

export async function listPeopleDirectory(
  page = 1,
  pageSize = 20
): Promise<PaginatedDirectory<DirectoryRecord>> {
  return graphRequest<PaginatedDirectory<DirectoryRecord>>(
    `/api/v1/graph/people?page=${page}&pageSize=${pageSize}`
  );
}

export async function listOrganizationsDirectory(
  page = 1,
  pageSize = 20,
  options?: { sortBy?: 'recent' | 'sponsorScore'; minSponsorScore?: number }
): Promise<PaginatedDirectory<DirectoryRecord>> {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (options?.sortBy) {
    params.set('sortBy', options.sortBy);
  }
  if (options?.minSponsorScore !== undefined) {
    params.set('minSponsorScore', String(options.minSponsorScore));
  }
  return graphRequest<PaginatedDirectory<DirectoryRecord>>(
    `/api/v1/graph/organizations?${params.toString()}`
  );
}

export async function listTopics(): Promise<TopicNode[]> {
  const body = await graphRequest<{ topics: TopicNode[] }>('/api/v1/graph/topics');
  return body.topics;
}

export async function createTopic(name: string): Promise<TopicNode> {
  const body = await graphRequest<{ topic: TopicNode }>('/api/v1/graph/topics', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
  return body.topic;
}

export async function listEvents(): Promise<EventNode[]> {
  const body = await graphRequest<{ events: EventNode[] }>('/api/v1/graph/events');
  return body.events;
}

export async function getGraphNode(id: string): Promise<GraphNodeDetail> {
  const body = await graphRequest<{ node: GraphNodeDetail }>(`/api/v1/graph/nodes/${id}`);
  return body.node;
}

export async function createPerson(input: {
  name: string;
  email?: string;
  title?: string;
  confirmDuplicate?: boolean;
}): Promise<PersonNode> {
  const body = await graphRequest<{ person: PersonNode }>('/api/v1/graph/people', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return body.person;
}

export async function updatePerson(
  id: string,
  input: { name?: string; email?: string | null; title?: string | null }
): Promise<PersonNode> {
  const body = await graphRequest<{ person: PersonNode }>(`/api/v1/graph/people/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return body.person;
}

export async function deletePerson(id: string): Promise<void> {
  await graphRequest(`/api/v1/graph/people/${id}`, { method: 'DELETE' });
}

export async function createOrganization(input: {
  name: string;
  website?: string;
  sector?: string;
  confirmDuplicate?: boolean;
}): Promise<OrganizationNode> {
  const body = await graphRequest<{ organization: OrganizationNode }>(
    '/api/v1/graph/organizations',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  return body.organization;
}

export async function updateOrganization(
  id: string,
  input: { name?: string; website?: string | null; sector?: string | null }
): Promise<OrganizationNode> {
  const body = await graphRequest<{ organization: OrganizationNode }>(
    `/api/v1/graph/organizations/${id}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    }
  );
  return body.organization;
}

export async function deleteOrganization(id: string): Promise<void> {
  await graphRequest(`/api/v1/graph/organizations/${id}`, { method: 'DELETE' });
}

export async function createEvent(input: {
  name: string;
  eventDate?: string;
  location?: string;
  description?: string;
}): Promise<EventNode> {
  const body = await graphRequest<{ event: EventNode }>('/api/v1/graph/events', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return body.event;
}

export async function assignTopicTag(nodeId: string, topicId: string): Promise<GraphNodeDetail> {
  const body = await graphRequest<{ node: GraphNodeDetail }>(
    `/api/v1/graph/nodes/${nodeId}/topics`,
    {
      method: 'POST',
      body: JSON.stringify({ topicId }),
    }
  );
  return body.node;
}

export async function removeTopicTag(nodeId: string, topicId: string): Promise<GraphNodeDetail> {
  const body = await graphRequest<{ node: GraphNodeDetail }>(
    `/api/v1/graph/nodes/${nodeId}/topics/${topicId}`,
    { method: 'DELETE' }
  );
  return body.node;
}

export async function createRelationship(input: {
  fromId: string;
  toId: string;
  kind: GraphRelationshipKind;
  confirmDuplicate?: boolean;
}): Promise<GraphNodeDetail> {
  const body = await graphRequest<{ node: GraphNodeDetail }>('/api/v1/graph/relationships', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return body.node;
}

export async function deleteRelationship(input: {
  fromId: string;
  toId: string;
  kind: GraphRelationshipKind;
}): Promise<void> {
  await graphRequest('/api/v1/graph/relationships', {
    method: 'DELETE',
    body: JSON.stringify(input),
  });
}

export async function listDuplicateCandidates(): Promise<DuplicateCandidate[]> {
  const body = await graphRequest<{ candidates: DuplicateCandidate[] }>(
    '/api/v1/graph/duplicates'
  );
  return body.candidates;
}

export async function getDuplicateComparison(id: string): Promise<DuplicateComparison> {
  return graphRequest<DuplicateComparison>(`/api/v1/graph/duplicates/${id}`);
}

export async function mergeDuplicateCandidate(
  id: string,
  input: {
    survivingNodeId: string;
    fieldSources: Record<string, FieldSource>;
  }
): Promise<{ survivingNodeId: string; node: GraphNodeDetail }> {
  return graphRequest(`/api/v1/graph/duplicates/${id}/merge`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function dismissDuplicateCandidate(id: string): Promise<void> {
  await graphRequest(`/api/v1/graph/duplicates/${id}/dismiss`, { method: 'POST' });
}
