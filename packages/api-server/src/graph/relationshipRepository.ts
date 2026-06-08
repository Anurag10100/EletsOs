import type { Driver } from 'neo4j-driver';
import { AppError } from '../errors/AppError.js';
import {
  GRAPH_RELATIONSHIP_KINDS,
  type GraphRelationship,
  type GraphRelationshipKind,
  entitySubtitle,
  labelToEntityType,
  nodeToString,
  withNeo4jSession,
} from './types.js';

export function isRelationshipKind(value: string): value is GraphRelationshipKind {
  return (GRAPH_RELATIONSHIP_KINDS as readonly string[]).includes(value);
}

export async function relationshipExists(
  driver: Driver,
  fromId: string,
  toId: string,
  kind: GraphRelationshipKind
): Promise<boolean> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (from {id: $fromId})-[r:RELATED_TO {kind: $kind}]->(to {id: $toId})
       RETURN count(r) AS count`,
      { fromId, toId, kind }
    );
    return Number(result.records[0]?.get('count') ?? 0) > 0;
  });
}

export async function createRelationship(
  driver: Driver,
  fromId: string,
  toId: string,
  kind: GraphRelationshipKind,
  allowDuplicate = false
): Promise<'created' | 'exists'> {
  if (fromId === toId) {
    throw new AppError(400, 'INVALID_BODY', 'Cannot relate a node to itself');
  }

  const exists = await relationshipExists(driver, fromId, toId, kind);
  if (exists && !allowDuplicate) {
    throw new AppError(409, 'DUPLICATE_RELATIONSHIP', 'This relationship already exists');
  }
  if (exists) {
    return 'exists';
  }

  await withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (from {id: $fromId})
       MATCH (to {id: $toId})
       CREATE (from)-[r:RELATED_TO {kind: $kind, createdAt: datetime(), updatedAt: datetime()}]->(to)
       RETURN from, to`,
      { fromId, toId, kind }
    );
    if (result.records.length === 0) {
      throw new AppError(404, 'NOT_FOUND', 'One or both nodes not found');
    }
  });
  return 'created';
}

export async function deleteRelationship(
  driver: Driver,
  fromId: string,
  toId: string,
  kind: GraphRelationshipKind
): Promise<boolean> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (from {id: $fromId})-[r:RELATED_TO {kind: $kind}]->(to {id: $toId})
       DELETE r
       RETURN count(r) AS deleted`,
      { fromId, toId, kind }
    );
    const deleted = result.records[0]?.get('deleted');
    return Number(deleted) > 0;
  });
}

function mapRelationshipNode(
  node: { properties: Record<string, unknown> },
  labels: string[]
): GraphRelationship['node'] {
  const entityType = labelToEntityType(labels);
  if (!entityType) {
    throw new Error('Unsupported graph node label');
  }
  const props = node.properties;
  return {
    entityType,
    id: String(props.id),
    name: String(props.name),
    subtitle: entitySubtitle(entityType, props),
  };
}

export async function listRelationshipsForNode(
  driver: Driver,
  nodeId: string
): Promise<GraphRelationship[]> {
  return withNeo4jSession(driver, async (session) => {
    const outgoing = await session.run(
      `MATCH (n {id: $nodeId})-[r:RELATED_TO]->(other)
       RETURN r.kind AS kind, labels(other) AS labels, other AS node`,
      { nodeId }
    );
    const incoming = await session.run(
      `MATCH (other)-[r:RELATED_TO]->(n {id: $nodeId})
       RETURN r.kind AS kind, labels(other) AS labels, other AS node`,
      { nodeId }
    );

    const relationships: GraphRelationship[] = [];

    for (const record of outgoing.records) {
      relationships.push({
        kind: String(record.get('kind')),
        direction: 'outgoing',
        node: mapRelationshipNode(record.get('node'), record.get('labels') as string[]),
      });
    }

    for (const record of incoming.records) {
      relationships.push({
        kind: String(record.get('kind')),
        direction: 'incoming',
        node: mapRelationshipNode(record.get('node'), record.get('labels') as string[]),
      });
    }

    return relationships.sort((a, b) => a.kind.localeCompare(b.kind));
  });
}

export function nodePropertiesForDetail(
  entityType: ReturnType<typeof labelToEntityType>,
  props: Record<string, unknown>
): Record<string, string | null> {
  if (!entityType) {
    return {};
  }
  if (entityType === 'person') {
    return {
      email: nodeToString(props.email),
      title: nodeToString(props.title),
    };
  }
  if (entityType === 'organization') {
    return {
      website: nodeToString(props.website),
      sector: nodeToString(props.sector),
    };
  }
  if (entityType === 'event') {
    return {
      eventDate: nodeToString(props.eventDate),
      location: nodeToString(props.location),
      description: nodeToString(props.description),
    };
  }
  return {};
}

export function isStaleRecord(updatedAt: string): boolean {
  const updated = new Date(updatedAt).getTime();
  if (Number.isNaN(updated)) {
    return false;
  }
  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  return Date.now() - updated > ninetyDaysMs;
}
