import type { Driver } from 'neo4j-driver';
import { mapPerson, withNeo4jSession } from './types.js';

export interface DuplicateCandidate {
  id: string;
  name: string;
  email: string | null;
}

export async function findPersonDuplicateCandidates(
  driver: Driver,
  name: string,
  email?: string
): Promise<DuplicateCandidate[]> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (p:Person)
       WHERE toLower(p.name) = toLower($name)
          OR ($email IS NOT NULL AND p.email = $email)
       RETURN p
       LIMIT 5`,
      { name: name.trim(), email: email?.trim() || null }
    );
    return result.records.map((record) => {
      const person = mapPerson(record);
      return { id: person.id, name: person.name, email: person.email };
    });
  });
}

export async function findOrganizationDuplicateCandidates(
  driver: Driver,
  name: string
): Promise<DuplicateCandidate[]> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (o:Organization)
       WHERE toLower(o.name) = toLower($name)
       RETURN o
       LIMIT 5`,
      { name: name.trim() }
    );
    return result.records.map((record) => {
      const props = record.get('o').properties as Record<string, unknown>;
      return {
        id: String(props.id),
        name: String(props.name),
        email: null,
      };
    });
  });
}

export async function deletePerson(driver: Driver, id: string): Promise<boolean> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (p:Person {id: $id})
       DETACH DELETE p
       RETURN count(p) AS deleted`,
      { id }
    );
    return Number(result.records[0]?.get('deleted') ?? 0) > 0;
  });
}

export async function deleteOrganization(driver: Driver, id: string): Promise<boolean> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (o:Organization {id: $id})
       DETACH DELETE o
       RETURN count(o) AS deleted`,
      { id }
    );
    return Number(result.records[0]?.get('deleted') ?? 0) > 0;
  });
}
