import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import type { DuplicateEntityType } from './duplicateRepository.js';
import { insertDuplicateCandidate } from './duplicateRepository.js';
import { mapOrganization, mapPerson, withNeo4jSession } from './types.js';

interface DetectedPair {
  otherId: string;
  matchScore: number;
}

function scorePersonMatch(
  nameA: string,
  emailA: string | null,
  nameB: string,
  emailB: string | null
): number | null {
  const lowerA = nameA.trim().toLowerCase();
  const lowerB = nameB.trim().toLowerCase();
  if (emailA && emailB && emailA.toLowerCase() === emailB.toLowerCase()) {
    return 0.98;
  }
  if (lowerA === lowerB) {
    return 0.95;
  }
  if (lowerA.length > 3 && (lowerA.includes(lowerB) || lowerB.includes(lowerA))) {
    return 0.85;
  }
  return null;
}

function scoreOrganizationMatch(nameA: string, nameB: string): number | null {
  const lowerA = nameA.trim().toLowerCase();
  const lowerB = nameB.trim().toLowerCase();
  if (lowerA === lowerB) {
    return 0.95;
  }
  if (lowerA.length > 3 && (lowerA.includes(lowerB) || lowerB.includes(lowerA))) {
    return 0.85;
  }
  return null;
}

async function detectPersonPairs(driver: Driver, nodeId: string): Promise<DetectedPair[]> {
  return withNeo4jSession(driver, async (session) => {
    const base = await session.run(`MATCH (p:Person {id: $nodeId}) RETURN p`, { nodeId });
    const record = base.records[0];
    if (!record) {
      return [];
    }
    const person = mapPerson(record);
    const result = await session.run(
      `MATCH (other:Person)
       WHERE other.id <> $nodeId
       RETURN other`,
      { nodeId }
    );
    const pairs: DetectedPair[] = [];
    for (const otherRecord of result.records) {
      const other = mapPerson(otherRecord);
      const score = scorePersonMatch(person.name, person.email, other.name, other.email);
      if (score !== null) {
        pairs.push({ otherId: other.id, matchScore: score });
      }
    }
    return pairs;
  });
}

async function detectOrganizationPairs(driver: Driver, nodeId: string): Promise<DetectedPair[]> {
  return withNeo4jSession(driver, async (session) => {
    const base = await session.run(`MATCH (o:Organization {id: $nodeId}) RETURN o`, { nodeId });
    const record = base.records[0];
    if (!record) {
      return [];
    }
    const org = mapOrganization(record);
    const result = await session.run(
      `MATCH (other:Organization)
       WHERE other.id <> $nodeId
       RETURN other`,
      { nodeId }
    );
    const pairs: DetectedPair[] = [];
    for (const otherRecord of result.records) {
      const other = mapOrganization(otherRecord);
      const score = scoreOrganizationMatch(org.name, other.name);
      if (score !== null) {
        pairs.push({ otherId: other.id, matchScore: score });
      }
    }
    return pairs;
  });
}

/** Scans Neo4j for near-matching nodes and queues new duplicate candidate pairs. */
export async function scanAndQueueDuplicatesForNode(
  driver: Driver,
  pool: pg.Pool,
  entityType: DuplicateEntityType,
  nodeId: string
): Promise<number> {
  const pairs =
    entityType === 'person'
      ? await detectPersonPairs(driver, nodeId)
      : await detectOrganizationPairs(driver, nodeId);

  let queued = 0;
  for (const pair of pairs) {
    const inserted = await insertDuplicateCandidate(pool, {
      entityType,
      nodeIdA: nodeId,
      nodeIdB: pair.otherId,
      matchScore: pair.matchScore,
    });
    if (inserted) {
      queued += 1;
    }
  }
  return queued;
}
