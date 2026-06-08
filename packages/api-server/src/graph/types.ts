import type { Driver, Record as Neo4jRecord, Session } from 'neo4j-driver';

export type GraphEntityType = 'person' | 'organization' | 'topic' | 'event';

export type GraphNodeLabel = 'Person' | 'Organization' | 'Topic' | 'EventNode';

export const GRAPH_RELATIONSHIP_KINDS = [
  'attended',
  'spoke_at',
  'sponsored',
  'introduced',
  'knows',
  'partnered_with',
] as const;

export type GraphRelationshipKind = (typeof GRAPH_RELATIONSHIP_KINDS)[number];

export interface PersonNode {
  id: string;
  name: string;
  email: string | null;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationNode {
  id: string;
  name: string;
  website: string | null;
  sector: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorksAtLink {
  organizationId: string;
  organizationName: string;
  title: string | null;
}

export interface PersonDetail extends PersonNode {
  worksAt: WorksAtLink[];
}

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

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface EngagementHistoryItem {
  eventId: string;
  eventName: string;
  eventDate: string | null;
  role: string;
  viaPersonName?: string | null;
}

export interface AssociatedPerson {
  id: string;
  name: string;
  title: string | null;
}

export interface TopicNode {
  id: string;
  name: string;
  createdAt: string;
}

export interface EventNode {
  id: string;
  name: string;
  eventDate: string | null;
  location: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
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

export interface GraphNodeDetail {
  entityType: GraphEntityType;
  id: string;
  name: string;
  updatedAt: string;
  isStale: boolean;
  properties: Record<string, string | null>;
  topics: TopicNode[];
  worksAt: WorksAtLink[];
  associatedPeople: AssociatedPerson[];
  relationships: GraphRelationship[];
  engagementHistory: EngagementHistoryItem[];
}

export async function withNeo4jSession<T>(
  driver: Driver,
  fn: (session: Session) => Promise<T>
): Promise<T> {
  const session = driver.session();
  try {
    return await fn(session);
  } finally {
    await session.close();
  }
}

export function nodeToString(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'object' && value !== null && 'toString' in value) {
    return String(value);
  }
  return String(value);
}

export function mapPerson(record: Neo4jRecord, key = 'p'): PersonNode {
  const node = record.get(key);
  const props = node.properties as Record<string, unknown>;
  return {
    id: String(props.id),
    name: String(props.name),
    email: nodeToString(props.email),
    title: nodeToString(props.title),
    createdAt: nodeToString(props.createdAt) ?? new Date().toISOString(),
    updatedAt: nodeToString(props.updatedAt) ?? new Date().toISOString(),
  };
}

export function mapOrganization(record: Neo4jRecord, key = 'o'): OrganizationNode {
  const node = record.get(key);
  const props = node.properties as Record<string, unknown>;
  return {
    id: String(props.id),
    name: String(props.name),
    website: nodeToString(props.website),
    sector: nodeToString(props.sector),
    createdAt: nodeToString(props.createdAt) ?? new Date().toISOString(),
    updatedAt: nodeToString(props.updatedAt) ?? new Date().toISOString(),
  };
}

export function mapTopic(record: Neo4jRecord, key = 't'): TopicNode {
  const node = record.get(key);
  const props = node.properties as Record<string, unknown>;
  return {
    id: String(props.id),
    name: String(props.name),
    createdAt: nodeToString(props.createdAt) ?? new Date().toISOString(),
  };
}

export function mapEvent(record: Neo4jRecord, key = 'e'): EventNode {
  const node = record.get(key);
  const props = node.properties as Record<string, unknown>;
  return {
    id: String(props.id),
    name: String(props.name),
    eventDate: nodeToString(props.eventDate),
    location: nodeToString(props.location),
    description: nodeToString(props.description),
    createdAt: nodeToString(props.createdAt) ?? new Date().toISOString(),
    updatedAt: nodeToString(props.updatedAt) ?? new Date().toISOString(),
  };
}

export function labelToEntityType(labels: string[]): GraphEntityType | null {
  if (labels.includes('Person')) {
    return 'person';
  }
  if (labels.includes('Organization')) {
    return 'organization';
  }
  if (labels.includes('Topic')) {
    return 'topic';
  }
  if (labels.includes('EventNode')) {
    return 'event';
  }
  return null;
}

export function entitySubtitle(
  entityType: GraphEntityType,
  props: Record<string, unknown>
): string | null {
  if (entityType === 'person') {
    return nodeToString(props.title) ?? nodeToString(props.email);
  }
  if (entityType === 'organization') {
    return nodeToString(props.sector);
  }
  if (entityType === 'event') {
    return nodeToString(props.eventDate) ?? nodeToString(props.location);
  }
  return null;
}
