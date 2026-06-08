import neo4j, { type Driver } from 'neo4j-driver';
import type { DirectoryRecord, PaginatedResult } from './types.js';
import { nodeToString, withNeo4jSession } from './types.js';

function parsePagination(pageRaw: unknown, pageSizeRaw: unknown): { page: number; pageSize: number; skip: number } {
  const page = Math.max(1, Math.trunc(Number(pageRaw)) || 1);
  const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(pageSizeRaw)) || 20));
  return { page, pageSize, skip: (page - 1) * pageSize };
}

export async function listPeopleDirectory(
  driver: Driver,
  pageRaw: unknown,
  pageSizeRaw: unknown
): Promise<PaginatedResult<DirectoryRecord>> {
  const { page, pageSize, skip } = parsePagination(pageRaw, pageSizeRaw);

  return withNeo4jSession(driver, async (session) => {
    const countResult = await session.run(`MATCH (p:Person) RETURN count(p) AS total`);
    const total = Number(countResult.records[0]?.get('total') ?? 0);

    const result = await session.run(
      `MATCH (p:Person)
       OPTIONAL MATCH (p)-[:WORKS_AT]->(o:Organization)
       WITH p, head(collect(o)) AS org
       RETURN p.id AS id, p.name AS name, p.email AS email,
              org.name AS primaryOrganization, toString(p.updatedAt) AS updatedAt
       ORDER BY p.updatedAt DESC
       SKIP $skip LIMIT $pageSize`,
      { skip: neo4j.int(skip), pageSize: neo4j.int(pageSize) }
    );

    const items: DirectoryRecord[] = result.records.map((record) => ({
      id: String(record.get('id')),
      name: String(record.get('name')),
      primaryOrganization: nodeToString(record.get('primaryOrganization')),
      updatedAt: String(record.get('updatedAt')),
      email: nodeToString(record.get('email')),
    }));

    return { items, total, page, pageSize };
  });
}

export interface OrganizationDirectoryFilters {
  sortBy?: 'recent' | 'sponsorScore';
  minSponsorScore?: number;
}

export async function listOrganizationsDirectory(
  driver: Driver,
  pageRaw: unknown,
  pageSizeRaw: unknown,
  filters: OrganizationDirectoryFilters = {}
): Promise<PaginatedResult<DirectoryRecord>> {
  const { page, pageSize, skip } = parsePagination(pageRaw, pageSizeRaw);
  const minScore = filters.minSponsorScore ?? null;
  const orderClause =
    filters.sortBy === 'sponsorScore'
      ? 'ORDER BY coalesce(o.sponsorScoreLikelihood, -1) DESC, o.name ASC'
      : 'ORDER BY o.updatedAt DESC';

  return withNeo4jSession(driver, async (session) => {
    const countResult = await session.run(
      `MATCH (o:Organization)
       WHERE ($minScore IS NULL OR coalesce(o.sponsorScoreLikelihood, 0) >= $minScore)
       RETURN count(o) AS total`,
      { minScore }
    );
    const total = Number(countResult.records[0]?.get('total') ?? 0);

    const result = await session.run(
      `MATCH (o:Organization)
       WHERE ($minScore IS NULL OR coalesce(o.sponsorScoreLikelihood, 0) >= $minScore)
       RETURN o.id AS id,
              o.name AS name,
              o.sector AS sector,
              toString(o.updatedAt) AS updatedAt,
              o.sponsorScoreLikelihood AS sponsorScoreLikelihood,
              o.sponsorScoreConfidence AS sponsorScoreConfidence,
              toString(o.sponsorScoreUpdatedAt) AS sponsorScoreUpdatedAt
       ${orderClause}
       SKIP $skip LIMIT $pageSize`,
      { skip: neo4j.int(skip), pageSize: neo4j.int(pageSize), minScore }
    );

    const items: DirectoryRecord[] = result.records.map((record) => ({
      id: String(record.get('id')),
      name: String(record.get('name')),
      primaryOrganization: null,
      updatedAt: String(record.get('updatedAt')),
      sector: nodeToString(record.get('sector')),
      sponsorScoreLikelihood:
        record.get('sponsorScoreLikelihood') === null
          ? null
          : Number(record.get('sponsorScoreLikelihood')),
      sponsorScoreConfidence: nodeToString(record.get('sponsorScoreConfidence')) as
        | 'high'
        | 'low'
        | null,
      sponsorScoreUpdatedAt: nodeToString(record.get('sponsorScoreUpdatedAt')),
    }));

    return { items, total, page, pageSize };
  });
}

export async function listPeopleAtOrganization(
  driver: Driver,
  organizationId: string
): Promise<Array<{ id: string; name: string; title: string | null }>> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (p:Person)-[r:WORKS_AT]->(o:Organization {id: $organizationId})
       RETURN p.id AS id, p.name AS name, r.title AS title
       ORDER BY p.name`,
      { organizationId }
    );
    return result.records.map((record) => ({
      id: String(record.get('id')),
      name: String(record.get('name')),
      title: nodeToString(record.get('title')),
    }));
  });
}
