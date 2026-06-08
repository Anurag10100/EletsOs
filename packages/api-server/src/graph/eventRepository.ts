import { randomUUID } from 'node:crypto';
import type { Driver } from 'neo4j-driver';
import type { EventNode } from './types.js';
import { mapEvent, withNeo4jSession } from './types.js';

export interface CreateEventInput {
  name: string;
  eventDate?: string;
  location?: string;
  description?: string;
}

export interface UpdateEventInput {
  name?: string;
  eventDate?: string | null;
  location?: string | null;
  description?: string | null;
}

export async function createEvent(driver: Driver, input: CreateEventInput): Promise<EventNode> {
  const id = randomUUID();
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `CREATE (e:EventNode {
         id: $id,
         name: $name,
         eventDate: $eventDate,
         location: $location,
         description: $description,
         createdAt: datetime(),
         updatedAt: datetime()
       })
       RETURN e`,
      {
        id,
        name: input.name.trim(),
        eventDate: input.eventDate?.trim() || null,
        location: input.location?.trim() || null,
        description: input.description?.trim() || null,
      }
    );
    return mapEvent(result.records[0]!);
  });
}

export async function getEventById(driver: Driver, id: string): Promise<EventNode | null> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(`MATCH (e:EventNode {id: $id}) RETURN e`, { id });
    const record = result.records[0];
    return record ? mapEvent(record) : null;
  });
}

export async function updateEvent(
  driver: Driver,
  id: string,
  input: UpdateEventInput
): Promise<EventNode | null> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (e:EventNode {id: $id})
       SET e += {
         name: coalesce($name, e.name),
         eventDate: coalesce($eventDate, e.eventDate),
         location: coalesce($location, e.location),
         description: coalesce($description, e.description),
         updatedAt: datetime()
       }
       RETURN e`,
      {
        id,
        name: input.name?.trim() ?? null,
        eventDate: input.eventDate === undefined ? null : input.eventDate,
        location: input.location === undefined ? null : input.location,
        description: input.description === undefined ? null : input.description,
      }
    );
    const record = result.records[0];
    return record ? mapEvent(record) : null;
  });
}

export async function listEvents(driver: Driver, limit = 50): Promise<EventNode[]> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (e:EventNode)
       RETURN e
       ORDER BY e.name
       LIMIT $limit`,
      { limit }
    );
    return result.records.map((record) => mapEvent(record));
  });
}
