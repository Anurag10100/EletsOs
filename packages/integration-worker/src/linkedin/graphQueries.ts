import type { Driver } from 'neo4j-driver';
import type { GraphContactTarget, GraphOrganizationTarget } from './types.js';

async function withSession<T>(driver: Driver, fn: (session: import('neo4j-driver').Session) => Promise<T>): Promise<T> {
  const session = driver.session();
  try {
    return await fn(session);
  } finally {
    await session.close();
  }
}

export async function listKnownContactsForLinkedIn(
  driver: Driver,
  limit: number
): Promise<GraphContactTarget[]> {
  return withSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (p:Person)
       WHERE p.email IS NOT NULL OR p.linkedinId IS NOT NULL
       RETURN p.id AS id, p.name AS name, p.email AS email, p.linkedinId AS linkedinId
       ORDER BY p.updatedAt DESC
       LIMIT $limit`,
      { limit }
    );

    return result.records.map((record) => ({
      id: String(record.get('id')),
      name: String(record.get('name')),
      email: record.get('email') ? String(record.get('email')) : null,
      linkedinId: record.get('linkedinId') ? String(record.get('linkedinId')) : null,
    }));
  });
}

export async function listTrackedOrganizationsForLinkedIn(
  driver: Driver,
  limit: number
): Promise<GraphOrganizationTarget[]> {
  return withSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (o:Organization)
       RETURN o.id AS id, o.name AS name, o.sector AS sector, o.linkedinOrganizationId AS linkedinOrganizationId
       ORDER BY o.updatedAt DESC
       LIMIT $limit`,
      { limit }
    );

    return result.records.map((record) => ({
      id: String(record.get('id')),
      name: String(record.get('name')),
      sector: record.get('sector') ? String(record.get('sector')) : null,
      linkedinOrganizationId: record.get('linkedinOrganizationId')
        ? String(record.get('linkedinOrganizationId'))
        : null,
    }));
  });
}
