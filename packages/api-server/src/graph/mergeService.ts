import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import { AppError } from '../errors/AppError.js';
import type { DuplicateEntityType } from './duplicateRepository.js';
import {
  markDuplicateCandidateMerged,
  recordMergeHistory,
} from './duplicateRepository.js';
import { mapOrganization, mapPerson, withNeo4jSession } from './types.js';

export type FieldSource = 'a' | 'b';

const PERSON_FIELDS = ['name', 'email', 'title'] as const;
const ORGANIZATION_FIELDS = ['name', 'website', 'sector'] as const;

function pickFieldValue(
  field: string,
  source: FieldSource,
  nodeA: Record<string, string | null>,
  nodeB: Record<string, string | null>
): string | null {
  return source === 'a' ? nodeA[field] ?? null : nodeB[field] ?? null;
}

async function loadNodeFields(
  driver: Driver,
  entityType: DuplicateEntityType,
  nodeId: string
): Promise<Record<string, string | null>> {
  return withNeo4jSession(driver, async (session) => {
    if (entityType === 'person') {
      const result = await session.run(`MATCH (p:Person {id: $nodeId}) RETURN p`, { nodeId });
      const record = result.records[0];
      if (!record) {
        throw new AppError(404, 'NOT_FOUND', 'Person not found');
      }
      const person = mapPerson(record);
      return { name: person.name, email: person.email, title: person.title } as Record<
        string,
        string | null
      >;
    }
    const result = await session.run(`MATCH (o:Organization {id: $nodeId}) RETURN o`, { nodeId });
    const record = result.records[0];
    if (!record) {
      throw new AppError(404, 'NOT_FOUND', 'Organization not found');
    }
    const org = mapOrganization(record);
    return { name: org.name, website: org.website, sector: org.sector } as Record<
      string,
      string | null
    >;
  });
}

async function moveRelationships(
  driver: Driver,
  survivingId: string,
  removedId: string
): Promise<void> {
  await withNeo4jSession(driver, async (session) => {
    const outgoingRelated = await session.run(
      `MATCH (removed {id: $removedId})-[r:RELATED_TO]->(target)
       RETURN r.kind AS kind, target.id AS targetId`,
      { removedId }
    );
    for (const record of outgoingRelated.records) {
      await session.run(
        `MATCH (surviving {id: $survivingId})
         MATCH (target {id: $targetId})
         MERGE (surviving)-[r:RELATED_TO {kind: $kind}]->(target)
         SET r.updatedAt = datetime()`,
        {
          survivingId,
          targetId: String(record.get('targetId')),
          kind: String(record.get('kind')),
        }
      );
    }

    const incomingRelated = await session.run(
      `MATCH (source)-[r:RELATED_TO]->(removed {id: $removedId})
       RETURN r.kind AS kind, source.id AS sourceId`,
      { removedId }
    );
    for (const record of incomingRelated.records) {
      await session.run(
        `MATCH (source {id: $sourceId})
         MATCH (surviving {id: $survivingId})
         MERGE (source)-[r:RELATED_TO {kind: $kind}]->(surviving)
         SET r.updatedAt = datetime()`,
        {
          sourceId: String(record.get('sourceId')),
          survivingId,
          kind: String(record.get('kind')),
        }
      );
    }

    const worksAt = await session.run(
      `MATCH (removed:Person {id: $removedId})-[r:WORKS_AT]->(org:Organization)
       RETURN org.id AS orgId, r.title AS title`,
      { removedId }
    );
    for (const record of worksAt.records) {
      await session.run(
        `MATCH (surviving:Person {id: $survivingId})
         MATCH (org:Organization {id: $orgId})
         MERGE (surviving)-[r:WORKS_AT]->(org)
         SET r.title = coalesce(r.title, $title), r.updatedAt = datetime()`,
        {
          survivingId,
          orgId: String(record.get('orgId')),
          title: record.get('title'),
        }
      );
    }

    const incomingWorksAt = await session.run(
      `MATCH (person:Person)-[r:WORKS_AT]->(removed:Organization {id: $removedId})
       RETURN person.id AS personId, r.title AS title`,
      { removedId }
    );
    for (const record of incomingWorksAt.records) {
      await session.run(
        `MATCH (person:Person {id: $personId})
         MATCH (surviving:Organization {id: $survivingId})
         MERGE (person)-[r:WORKS_AT]->(surviving)
         SET r.title = coalesce(r.title, $title), r.updatedAt = datetime()`,
        {
          personId: String(record.get('personId')),
          survivingId,
          title: record.get('title'),
        }
      );
    }

    const tags = await session.run(
      `MATCH (removed)-[:TAGGED_WITH]->(topic:Topic)
       RETURN topic.id AS topicId`,
      { removedId }
    );
    for (const record of tags.records) {
      await session.run(
        `MATCH (surviving {id: $survivingId})
         MATCH (topic:Topic {id: $topicId})
         MERGE (surviving)-[:TAGGED_WITH]->(topic)`,
        {
          survivingId,
          topicId: String(record.get('topicId')),
        }
      );
    }

    await session.run(
      `MATCH (removed {id: $removedId})
       DETACH DELETE removed`,
      { removedId }
    );
  });
}

export async function mergeDuplicateNodes(
  driver: Driver,
  pool: pg.Pool,
  input: {
    candidateId: string;
    entityType: DuplicateEntityType;
    nodeIdA: string;
    nodeIdB: string;
    survivingNodeId: string;
    fieldSources: Record<string, FieldSource>;
    performedBy: string;
  }
): Promise<string> {
  const removedNodeId =
    input.survivingNodeId === input.nodeIdA ? input.nodeIdB : input.nodeIdA;
  if (input.survivingNodeId !== input.nodeIdA && input.survivingNodeId !== input.nodeIdB) {
    throw new AppError(400, 'INVALID_BODY', 'survivingNodeId must match one node in the pair');
  }

  const [fieldsA, fieldsB] = await Promise.all([
    loadNodeFields(driver, input.entityType, input.nodeIdA),
    loadNodeFields(driver, input.entityType, input.nodeIdB),
  ]);

  const fieldNames =
    input.entityType === 'person' ? PERSON_FIELDS : ORGANIZATION_FIELDS;
  const merged: Record<string, string | null> = {};
  for (const field of fieldNames) {
    const source = input.fieldSources[field] ?? 'a';
    merged[field] = pickFieldValue(field, source, fieldsA, fieldsB);
  }

  await withNeo4jSession(driver, async (session) => {
    const label = input.entityType === 'person' ? 'Person' : 'Organization';
    await session.run(
      `MATCH (n:${label} {id: $survivingNodeId})
       SET n += $fields, n.updatedAt = datetime()`,
      { survivingNodeId: input.survivingNodeId, fields: merged }
    );
  });

  await moveRelationships(driver, input.survivingNodeId, removedNodeId);
  await markDuplicateCandidateMerged(pool, input.candidateId);
  await recordMergeHistory(pool, {
    entityType: input.entityType,
    survivingNodeId: input.survivingNodeId,
    removedNodeId,
    performedBy: input.performedBy,
  });

  return input.survivingNodeId;
}
