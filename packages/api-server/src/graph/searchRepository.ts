import neo4j, { type Driver } from 'neo4j-driver';
import type { GraphRelationshipKind } from './types.js';
import { nodeToString, withNeo4jSession } from './types.js';

export interface DirectorySearchFilters {
  q?: string;
  topicId?: string;
  sector?: string;
  eventId?: string;
  relationshipKind?: GraphRelationshipKind;
  updatedAfter?: string;
  updatedBefore?: string;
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

function buildPersonSearchQuery(filters: DirectorySearchFilters): { cypher: string; params: Record<string, unknown> } {
  const q = filters.q?.trim().toLowerCase() ?? '';
  const params: Record<string, unknown> = {
    q: q || null,
    topicId: filters.topicId ?? null,
    sector: filters.sector ?? null,
    eventId: filters.eventId ?? null,
    relationshipKind: filters.relationshipKind ?? null,
    updatedAfter: filters.updatedAfter ?? null,
    updatedBefore: filters.updatedBefore ?? null,
  };

  const cypher = `
    MATCH (p:Person)
    OPTIONAL MATCH (p)-[:WORKS_AT]->(o:Organization)
    WITH p, head(collect(DISTINCT o)) AS org
    WHERE ($q IS NULL OR toLower(p.name) CONTAINS $q OR toLower(coalesce(p.email, '')) CONTAINS $q
           OR toLower(coalesce(p.title, '')) CONTAINS $q OR toLower(coalesce(org.name, '')) CONTAINS $q)
      AND ($topicId IS NULL OR EXISTS { MATCH (p)-[:TAGGED_WITH]->(:Topic {id: $topicId}) })
      AND ($sector IS NULL OR EXISTS { MATCH (p)-[:WORKS_AT]->(:Organization {sector: $sector}) })
      AND ($eventId IS NULL OR EXISTS {
        MATCH (p)-[er:RELATED_TO]->(:EventNode {id: $eventId})
        WHERE ($relationshipKind IS NULL OR er.kind = $relationshipKind)
      })
      AND ($relationshipKind IS NULL OR $eventId IS NOT NULL OR EXISTS {
        MATCH (p)-[rr:RELATED_TO]->()
        WHERE rr.kind = $relationshipKind
      })
      AND ($updatedAfter IS NULL OR p.updatedAt >= datetime($updatedAfter))
      AND ($updatedBefore IS NULL OR p.updatedAt <= datetime($updatedBefore))
    RETURN 'person' AS entityType, p.id AS id, p.name AS name,
           coalesce(p.title, p.email) AS subtitle, org.name AS primaryOrganization,
           toString(p.updatedAt) AS updatedAt, 1.0 AS score
    ORDER BY p.updatedAt DESC
    LIMIT $limit`;

  return { cypher, params };
}

function buildOrganizationSearchQuery(filters: DirectorySearchFilters): { cypher: string; params: Record<string, unknown> } {
  const q = filters.q?.trim().toLowerCase() ?? '';
  const params: Record<string, unknown> = {
    q: q || null,
    topicId: filters.topicId ?? null,
    sector: filters.sector ?? null,
    eventId: filters.eventId ?? null,
    relationshipKind: filters.relationshipKind ?? null,
    updatedAfter: filters.updatedAfter ?? null,
    updatedBefore: filters.updatedBefore ?? null,
  };

  const cypher = `
    MATCH (o:Organization)
    WHERE ($q IS NULL OR toLower(o.name) CONTAINS $q OR toLower(coalesce(o.sector, '')) CONTAINS $q)
      AND ($sector IS NULL OR o.sector = $sector)
      AND ($topicId IS NULL OR EXISTS { MATCH (o)-[:TAGGED_WITH]->(:Topic {id: $topicId}) })
      AND ($eventId IS NULL OR EXISTS {
        MATCH (o)-[er:RELATED_TO]->(:EventNode {id: $eventId})
        WHERE ($relationshipKind IS NULL OR er.kind = $relationshipKind)
      })
      AND ($relationshipKind IS NULL OR $eventId IS NOT NULL OR EXISTS {
        MATCH (o)-[rr:RELATED_TO]->()
        WHERE rr.kind = $relationshipKind
      })
      AND ($updatedAfter IS NULL OR o.updatedAt >= datetime($updatedAfter))
      AND ($updatedBefore IS NULL OR o.updatedAt <= datetime($updatedBefore))
    RETURN 'organization' AS entityType, o.id AS id, o.name AS name,
           o.sector AS subtitle, NULL AS primaryOrganization,
           toString(o.updatedAt) AS updatedAt, 1.0 AS score
    ORDER BY o.updatedAt DESC
    LIMIT $limit`;

  return { cypher, params };
}

export async function searchDirectory(
  driver: Driver,
  filters: DirectorySearchFilters,
  limit = 50
): Promise<DirectorySearchResult[]> {
  const limitInt = neo4j.int(Math.max(1, Math.trunc(limit)));

  return withNeo4jSession(driver, async (session) => {
    const personQuery = buildPersonSearchQuery(filters);
    const orgQuery = buildOrganizationSearchQuery(filters);

    const people = await session.run(personQuery.cypher, { ...personQuery.params, limit: limitInt });
    const orgs = await session.run(orgQuery.cypher, { ...orgQuery.params, limit: limitInt });

    const results: DirectorySearchResult[] = [];

    for (const record of people.records) {
      results.push({
        entityType: 'person',
        id: String(record.get('id')),
        name: String(record.get('name')),
        subtitle: nodeToString(record.get('subtitle')),
        primaryOrganization: nodeToString(record.get('primaryOrganization')),
        updatedAt: String(record.get('updatedAt')),
        score: Number(record.get('score')),
      });
    }

    for (const record of orgs.records) {
      results.push({
        entityType: 'organization',
        id: String(record.get('id')),
        name: String(record.get('name')),
        subtitle: nodeToString(record.get('subtitle')),
        primaryOrganization: null,
        updatedAt: String(record.get('updatedAt')),
        score: Number(record.get('score')),
      });
    }

    return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit);
  });
}
