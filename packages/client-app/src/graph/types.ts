export type GraphEntityType = 'person' | 'organization' | 'topic' | 'event';

export interface DirectorySearchResult {
  entityType: 'person' | 'organization';
  id: string;
  name: string;
  subtitle: string | null;
  primaryOrganization: string | null;
  updatedAt: string;
  score: number;
}

export interface DirectoryRecord {
  id: string;
  name: string;
  primaryOrganization: string | null;
  updatedAt: string;
  email?: string | null;
  sector?: string | null;
  sponsorScoreLikelihood?: number | null;
  sponsorScoreConfidence?: 'high' | 'low' | null;
  sponsorScoreUpdatedAt?: string | null;
}

export interface PaginatedDirectory<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PersonNode {
  id: string;
  name: string;
  email: string | null;
  title: string | null;
}

export interface OrganizationNode {
  id: string;
  name: string;
  website: string | null;
  sector: string | null;
}

export interface TopicNode {
  id: string;
  name: string;
}

export interface EventNode {
  id: string;
  name: string;
  eventDate: string | null;
  location: string | null;
  description: string | null;
}

export interface GraphRelationship {
  kind: string;
  direction: 'outgoing' | 'incoming';
  node: {
    entityType: GraphEntityType;
    id: string;
    name: string;
    subtitle: string | null;
  };
}

export interface EngagementHistoryItem {
  eventId: string;
  eventName: string;
  eventDate: string | null;
  role: string;
  viaPersonName?: string | null;
}

export interface GraphNodeDetail {
  entityType: GraphEntityType;
  id: string;
  name: string;
  updatedAt: string;
  isStale: boolean;
  properties: Record<string, string | null>;
  topics: TopicNode[];
  worksAt: Array<{
    organizationId: string;
    organizationName: string;
    title: string | null;
  }>;
  associatedPeople: Array<{ id: string; name: string; title: string | null }>;
  relationships: GraphRelationship[];
  engagementHistory: EngagementHistoryItem[];
}

export const GRAPH_RELATIONSHIP_KINDS = [
  'attended',
  'spoke_at',
  'sponsored',
  'introduced',
  'knows',
  'partnered_with',
] as const;

export type GraphRelationshipKind = (typeof GRAPH_RELATIONSHIP_KINDS)[number];

export interface DirectorySearchFilters {
  q?: string;
  topicId?: string;
  sector?: string;
  eventId?: string;
  relationshipKind?: GraphRelationshipKind;
  updatedAfter?: string;
  updatedBefore?: string;
}

export function entityProfilePath(entityType: GraphEntityType, id: string): string {
  return `/directory/${entityType}/${id}`;
}

export interface DuplicateCandidate {
  id: string;
  entityType: 'person' | 'organization';
  nodeIdA: string;
  nodeIdB: string;
  matchScore: number | null;
  status: 'pending' | 'merged' | 'dismissed';
  createdAt: string;
}

export interface DuplicateComparison {
  candidate: DuplicateCandidate;
  comparison: {
    nodeA: GraphNodeDetail;
    nodeB: GraphNodeDetail;
  };
}

export type FieldSource = 'a' | 'b';

export class GraphApiError extends Error {
  code: string;
  candidates?: Array<{ id: string; name: string; email: string | null }>;

  constructor(
    code: string,
    message: string,
    candidates?: Array<{ id: string; name: string; email: string | null }>
  ) {
    super(message);
    this.code = code;
    this.candidates = candidates;
  }
}
