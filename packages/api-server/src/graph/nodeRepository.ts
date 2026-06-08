import type { Driver } from 'neo4j-driver';
import type { EngagementHistoryItem, GraphNodeDetail } from './types.js';
import { labelToEntityType, nodeToString, withNeo4jSession } from './types.js';
import {
  isStaleRecord,
  listRelationshipsForNode,
  nodePropertiesForDetail,
} from './relationshipRepository.js';
import { listPeopleAtOrganization } from './directoryRepository.js';
import { listTopicsForNode } from './topicRepository.js';

async function loadEngagementHistory(
  driver: Driver,
  id: string,
  entityType: GraphNodeDetail['entityType']
): Promise<EngagementHistoryItem[]> {
  return withNeo4jSession(driver, async (session) => {
    if (entityType === 'person') {
      const result = await session.run(
        `MATCH (p:Person {id: $id})-[r:RELATED_TO]->(e:EventNode)
         WHERE r.kind IN ['attended', 'spoke_at', 'sponsored']
         RETURN e.id AS eventId, e.name AS eventName, e.eventDate AS eventDate, r.kind AS role
         ORDER BY e.eventDate DESC`,
        { id }
      );
      return result.records.map((record) => ({
        eventId: String(record.get('eventId')),
        eventName: String(record.get('eventName')),
        eventDate: nodeToString(record.get('eventDate')),
        role: String(record.get('role')),
      }));
    }

    if (entityType === 'organization') {
      const direct = await session.run(
        `MATCH (o:Organization {id: $id})-[r:RELATED_TO]->(e:EventNode)
         WHERE r.kind IN ['sponsored', 'partnered_with']
         RETURN e.id AS eventId, e.name AS eventName, e.eventDate AS eventDate, r.kind AS role, NULL AS viaPersonName
         ORDER BY e.eventDate DESC`,
        { id }
      );
      const viaPeople = await session.run(
        `MATCH (o:Organization {id: $id})<-[:WORKS_AT]-(p:Person)-[r:RELATED_TO]->(e:EventNode)
         WHERE r.kind IN ['attended', 'spoke_at', 'sponsored']
         RETURN e.id AS eventId, e.name AS eventName, e.eventDate AS eventDate, r.kind AS role, p.name AS viaPersonName
         ORDER BY e.eventDate DESC`,
        { id }
      );

      const items = [...direct.records, ...viaPeople.records].map((record) => ({
        eventId: String(record.get('eventId')),
        eventName: String(record.get('eventName')),
        eventDate: nodeToString(record.get('eventDate')),
        role: String(record.get('role')),
        viaPersonName: nodeToString(record.get('viaPersonName')),
      }));
      return items;
    }

    if (entityType === 'event') {
      const result = await session.run(
        `MATCH (n)-[r:RELATED_TO]->(e:EventNode {id: $id})
         WHERE r.kind IN ['attended', 'spoke_at', 'sponsored', 'introduced', 'knows', 'partnered_with']
         RETURN e.id AS eventId, e.name AS eventName, e.eventDate AS eventDate, r.kind AS role, labels(n) AS labels, n.name AS entityName
         ORDER BY r.kind`,
        { id }
      );
      return result.records.map((record) => ({
        eventId: String(record.get('eventId')),
        eventName: String(record.get('entityName') ?? record.get('eventName')),
        eventDate: nodeToString(record.get('eventDate')),
        role: String(record.get('role')),
      }));
    }

    return [];
  });
}

export async function getGraphNodeById(
  driver: Driver,
  id: string
): Promise<GraphNodeDetail | null> {
  const base = await withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (n {id: $id})
       OPTIONAL MATCH (n:Person)-[w:WORKS_AT]->(o:Organization)
       RETURN n, labels(n) AS labels, collect({
         organizationId: o.id,
         organizationName: o.name,
         title: w.title
       }) AS worksAt`,
      { id }
    );
    const record = result.records[0];
    if (!record) {
      return null;
    }

    const node = record.get('n');
    const labels = record.get('labels') as string[];
    const entityType = labelToEntityType(labels);
    if (!entityType) {
      return null;
    }

    const props = node.properties as Record<string, unknown>;
    const updatedAt = nodeToString(props.updatedAt) ?? new Date().toISOString();
    const worksAtRaw = record.get('worksAt') as Array<{
      organizationId: string | null;
      organizationName: string | null;
      title: string | null;
    }>;

    return {
      entityType,
      id: String(props.id),
      name: String(props.name),
      updatedAt,
      isStale: isStaleRecord(updatedAt),
      properties: nodePropertiesForDetail(entityType, props),
      worksAt:
        entityType === 'person'
          ? worksAtRaw
              .filter((item) => item.organizationId)
              .map((item) => ({
                organizationId: String(item.organizationId),
                organizationName: String(item.organizationName),
                title: item.title ? String(item.title) : null,
              }))
          : [],
    };
  });

  if (!base) {
    return null;
  }

  const [relationships, topics, engagementHistory, associatedPeople] = await Promise.all([
    listRelationshipsForNode(driver, id),
    base.entityType === 'person' || base.entityType === 'organization'
      ? listTopicsForNode(driver, id)
      : Promise.resolve([]),
    loadEngagementHistory(driver, id, base.entityType),
    base.entityType === 'organization'
      ? listPeopleAtOrganization(driver, id)
      : Promise.resolve([]),
  ]);

  return { ...base, relationships, topics, engagementHistory, associatedPeople };
}
