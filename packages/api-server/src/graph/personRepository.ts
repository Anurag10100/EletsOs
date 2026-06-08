import { randomUUID } from 'node:crypto';
import type { Driver } from 'neo4j-driver';
import { AppError } from '../errors/AppError.js';
import { mergeManualOverrides, parseManualOverrides } from './manualOverrides.js';
import type { PersonDetail, PersonNode } from './types.js';
import { mapPerson, withNeo4jSession } from './types.js';

export interface CreatePersonInput {
  name: string;
  email?: string;
  title?: string;
}

export interface UpdatePersonInput {
  name?: string;
  email?: string | null;
  title?: string | null;
}

export async function createPerson(driver: Driver, input: CreatePersonInput): Promise<PersonNode> {
  const id = randomUUID();
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `CREATE (p:Person {
         id: $id,
         name: $name,
         email: $email,
         title: $title,
         createdAt: datetime(),
         updatedAt: datetime()
       })
       RETURN p`,
      {
        id,
        name: input.name.trim(),
        email: input.email?.trim() || null,
        title: input.title?.trim() || null,
      }
    );
    return mapPerson(result.records[0]!);
  });
}

export async function getPersonById(driver: Driver, id: string): Promise<PersonDetail | null> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (p:Person {id: $id})
       OPTIONAL MATCH (p)-[r:WORKS_AT]->(o:Organization)
       RETURN p, collect({
         organizationId: o.id,
         organizationName: o.name,
         title: r.title
       }) AS worksAt`,
      { id }
    );
    const record = result.records[0];
    if (!record) {
      return null;
    }
    const person = mapPerson(record);
    const worksAtRaw = record.get('worksAt') as Array<{
      organizationId: string | null;
      organizationName: string | null;
      title: string | null;
    }>;
    const worksAt = worksAtRaw
      .filter((item) => item.organizationId)
      .map((item) => ({
        organizationId: String(item.organizationId),
        organizationName: String(item.organizationName),
        title: item.title ? String(item.title) : null,
      }));
    return { ...person, worksAt };
  });
}

export async function updatePerson(
  driver: Driver,
  id: string,
  input: UpdatePersonInput
): Promise<PersonNode | null> {
  return withNeo4jSession(driver, async (session) => {
    const existing = await session.run(`MATCH (p:Person {id: $id}) RETURN p`, { id });
    const existingRecord = existing.records[0];
    if (!existingRecord) {
      return null;
    }

    const overrideFields: string[] = [];
    if (input.name !== undefined) {
      overrideFields.push('name');
    }
    if (input.email !== undefined) {
      overrideFields.push('email');
    }
    if (input.title !== undefined) {
      overrideFields.push('title');
    }
    const manualOverrides = mergeManualOverrides(
      parseManualOverrides(existingRecord.get('p').properties.manualOverrides),
      overrideFields
    );

    const result = await session.run(
      `MATCH (p:Person {id: $id})
       SET p += {
         name: coalesce($name, p.name),
         email: coalesce($email, p.email),
         title: coalesce($title, p.title),
         manualOverrides: $manualOverrides,
         updatedAt: datetime()
       }
       RETURN p`,
      {
        id,
        name: input.name?.trim() ?? null,
        email: input.email === undefined ? null : input.email,
        title: input.title === undefined ? null : input.title,
        manualOverrides,
      }
    );
    const record = result.records[0];
    return record ? mapPerson(record) : null;
  });
}

export async function linkPersonWorksAt(
  driver: Driver,
  personId: string,
  organizationId: string,
  title?: string
): Promise<void> {
  await withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (p:Person {id: $personId})
       MATCH (o:Organization {id: $organizationId})
       MERGE (p)-[r:WORKS_AT]->(o)
       SET r.title = $title, r.updatedAt = datetime()
       RETURN p, o`,
      {
        personId,
        organizationId,
        title: title?.trim() || null,
      }
    );
    if (result.records.length === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Person or organization not found');
    }
  });
}

export async function listPeople(driver: Driver, limit = 50): Promise<PersonNode[]> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (p:Person)
       RETURN p
       ORDER BY p.name
       LIMIT $limit`,
      { limit }
    );
    return result.records.map((record) => mapPerson(record));
  });
}
