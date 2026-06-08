import { randomUUID } from 'node:crypto';
import type { Driver } from 'neo4j-driver';
import { mergeManualOverrides, parseManualOverrides } from './manualOverrides.js';
import type { OrganizationNode } from './types.js';
import { mapOrganization, withNeo4jSession } from './types.js';

export interface CreateOrganizationInput {
  name: string;
  website?: string;
  sector?: string;
}

export interface UpdateOrganizationInput {
  name?: string;
  website?: string | null;
  sector?: string | null;
}

export async function createOrganization(
  driver: Driver,
  input: CreateOrganizationInput
): Promise<OrganizationNode> {
  const id = randomUUID();
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `CREATE (o:Organization {
         id: $id,
         name: $name,
         website: $website,
         sector: $sector,
         createdAt: datetime(),
         updatedAt: datetime()
       })
       RETURN o`,
      {
        id,
        name: input.name.trim(),
        website: input.website?.trim() || null,
        sector: input.sector?.trim() || null,
      }
    );
    return mapOrganization(result.records[0]!);
  });
}

export async function getOrganizationById(
  driver: Driver,
  id: string
): Promise<OrganizationNode | null> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(`MATCH (o:Organization {id: $id}) RETURN o`, { id });
    const record = result.records[0];
    return record ? mapOrganization(record) : null;
  });
}

export async function updateOrganization(
  driver: Driver,
  id: string,
  input: UpdateOrganizationInput
): Promise<OrganizationNode | null> {
  return withNeo4jSession(driver, async (session) => {
    const existing = await session.run(`MATCH (o:Organization {id: $id}) RETURN o`, { id });
    const existingRecord = existing.records[0];
    if (!existingRecord) {
      return null;
    }

    const overrideFields: string[] = [];
    if (input.name !== undefined) {
      overrideFields.push('name');
    }
    if (input.website !== undefined) {
      overrideFields.push('website');
    }
    if (input.sector !== undefined) {
      overrideFields.push('sector');
    }
    const manualOverrides = mergeManualOverrides(
      parseManualOverrides(existingRecord.get('o').properties.manualOverrides),
      overrideFields
    );

    const result = await session.run(
      `MATCH (o:Organization {id: $id})
       SET o += {
         name: coalesce($name, o.name),
         website: coalesce($website, o.website),
         sector: coalesce($sector, o.sector),
         manualOverrides: $manualOverrides,
         updatedAt: datetime()
       }
       RETURN o`,
      {
        id,
        name: input.name?.trim() ?? null,
        website: input.website === undefined ? null : input.website,
        sector: input.sector === undefined ? null : input.sector,
        manualOverrides,
      }
    );
    const record = result.records[0];
    return record ? mapOrganization(record) : null;
  });
}

export async function listOrganizations(driver: Driver, limit = 50): Promise<OrganizationNode[]> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (o:Organization)
       RETURN o
       ORDER BY o.name
       LIMIT $limit`,
      { limit }
    );
    return result.records.map((record) => mapOrganization(record));
  });
}
