import { randomUUID } from 'node:crypto';
import type { Driver } from 'neo4j-driver';
import { AppError } from '../errors/AppError.js';
import { createRelationship } from './relationshipRepository.js';
import { isFieldOverridden, parseManualOverrides } from './manualOverrides.js';
import type { GraphRelationshipKind, OrganizationNode, PersonNode } from './types.js';
import { mapOrganization, mapPerson, withNeo4jSession } from './types.js';

export interface UpsertPersonFromIntegrationInput {
  integration: string;
  name: string;
  email?: string;
  title?: string;
  organizationName?: string;
}

export interface UpsertOrganizationFromIntegrationInput {
  integration: string;
  name: string;
  website?: string;
  sector?: string;
}

export type IngestionUpsertAction = 'created' | 'updated';

export interface PersonIngestionResult {
  action: IngestionUpsertAction;
  person: PersonNode;
}

export interface OrganizationIngestionResult {
  action: IngestionUpsertAction;
  organization: OrganizationNode;
}

async function findPersonByNameAndEmail(
  driver: Driver,
  name: string,
  email: string
): Promise<PersonNode | null> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (p:Person)
       WHERE p.email IS NOT NULL
         AND toLower(p.email) = toLower($email)
         AND toLower(p.name) = toLower($name)
       RETURN p
       LIMIT 1`,
      { name: name.trim(), email: email.trim() }
    );
    const record = result.records[0];
    return record ? mapPerson(record) : null;
  });
}

async function findOrganizationByName(
  driver: Driver,
  name: string
): Promise<OrganizationNode | null> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (o:Organization)
       WHERE toLower(o.name) = toLower($name)
       RETURN o
       LIMIT 1`,
      { name: name.trim() }
    );
    const record = result.records[0];
    return record ? mapOrganization(record) : null;
  });
}

export async function findPersonByEmailOrName(
  driver: Driver,
  email?: string,
  name?: string
): Promise<PersonNode | null> {
  if (email?.trim()) {
    return withNeo4jSession(driver, async (session) => {
      const result = await session.run(
        `MATCH (p:Person)
         WHERE toLower(p.email) = toLower($email)
         RETURN p
         LIMIT 1`,
        { email: email.trim() }
      );
      const record = result.records[0];
      if (record) {
        return mapPerson(record);
      }
      if (name?.trim()) {
        const byName = await session.run(
          `MATCH (p:Person)
           WHERE toLower(p.name) = toLower($name)
           RETURN p
           LIMIT 1`,
          { name: name.trim() }
        );
        const nameRecord = byName.records[0];
        return nameRecord ? mapPerson(nameRecord) : null;
      }
      return null;
    });
  }
  if (name?.trim()) {
    return withNeo4jSession(driver, async (session) => {
      const result = await session.run(
        `MATCH (p:Person)
         WHERE toLower(p.name) = toLower($name)
         RETURN p
         LIMIT 1`,
        { name: name.trim() }
      );
      const record = result.records[0];
      return record ? mapPerson(record) : null;
    });
  }
  return null;
}

export async function upsertPersonFromIntegration(
  driver: Driver,
  input: UpsertPersonFromIntegrationInput
): Promise<PersonIngestionResult> {
  const name = input.name.trim();
  const email = input.email?.trim() || null;

  if (email) {
    const existing = await findPersonByNameAndEmail(driver, name, email);
    if (existing) {
      const updated = await updatePersonWithOverrideProtection(driver, existing.id, {
        name,
        email,
        title: input.title?.trim() || null,
        integration: input.integration,
      });
      if (input.organizationName?.trim()) {
        await ensureWorksAtByOrganizationName(driver, updated.id, input.organizationName, input.title);
      }
      return { action: 'updated', person: updated };
    }
  }

  const created = await createPersonFromIntegration(driver, {
    name,
    email,
    title: input.title?.trim() || null,
    integration: input.integration,
  });

  if (input.organizationName?.trim()) {
    await ensureWorksAtByOrganizationName(driver, created.id, input.organizationName, input.title);
  }

  return { action: 'created', person: created };
}

export async function upsertOrganizationFromIntegration(
  driver: Driver,
  input: UpsertOrganizationFromIntegrationInput
): Promise<OrganizationIngestionResult> {
  const name = input.name.trim();
  const existing = await findOrganizationByName(driver, name);

  if (existing) {
    const updated = await updateOrganizationWithOverrideProtection(driver, existing.id, {
      name,
      website: input.website?.trim() || null,
      sector: input.sector?.trim() || null,
      integration: input.integration,
    });
    return { action: 'updated', organization: updated };
  }

  const created = await createOrganizationFromIntegration(driver, {
    name,
    website: input.website?.trim() || null,
    sector: input.sector?.trim() || null,
    integration: input.integration,
  });
  return { action: 'created', organization: created };
}

async function createPersonFromIntegration(
  driver: Driver,
  input: { name: string; email: string | null; title: string | null; integration: string }
): Promise<PersonNode> {
  const id = randomUUID();
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `CREATE (p:Person {
         id: $id,
         name: $name,
         email: $email,
         title: $title,
         integrationSource: $integration,
         manualOverrides: [],
         createdAt: datetime(),
         updatedAt: datetime()
       })
       RETURN p`,
      { id, ...input }
    );
    return mapPerson(result.records[0]!);
  });
}

async function createOrganizationFromIntegration(
  driver: Driver,
  input: { name: string; website: string | null; sector: string | null; integration: string }
): Promise<OrganizationNode> {
  const id = randomUUID();
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `CREATE (o:Organization {
         id: $id,
         name: $name,
         website: $website,
         sector: $sector,
         integrationSource: $integration,
         manualOverrides: [],
         createdAt: datetime(),
         updatedAt: datetime()
       })
       RETURN o`,
      { id, ...input }
    );
    return mapOrganization(result.records[0]!);
  });
}

async function updatePersonWithOverrideProtection(
  driver: Driver,
  id: string,
  input: { name: string; email: string | null; title: string | null; integration: string }
): Promise<PersonNode> {
  return withNeo4jSession(driver, async (session) => {
    const existing = await session.run(`MATCH (p:Person {id: $id}) RETURN p`, { id });
    const record = existing.records[0];
    if (!record) {
      throw new AppError(404, 'NOT_FOUND', 'Person not found');
    }
    const person = mapPerson(record);
    const overrides = parseManualOverrides(record.get('p').properties.manualOverrides);

    const nextName = isFieldOverridden(overrides, 'name') ? person.name : input.name;
    const nextEmail = isFieldOverridden(overrides, 'email') ? person.email : input.email;
    const nextTitle = isFieldOverridden(overrides, 'title') ? person.title : input.title;

    const result = await session.run(
      `MATCH (p:Person {id: $id})
       SET p.name = $name,
           p.email = $email,
           p.title = $title,
           p.integrationSource = $integration,
           p.updatedAt = datetime()
       RETURN p`,
      {
        id,
        name: nextName,
        email: nextEmail,
        title: nextTitle,
        integration: input.integration,
      }
    );
    return mapPerson(result.records[0]!);
  });
}

async function updateOrganizationWithOverrideProtection(
  driver: Driver,
  id: string,
  input: { name: string; website: string | null; sector: string | null; integration: string }
): Promise<OrganizationNode> {
  return withNeo4jSession(driver, async (session) => {
    const existing = await session.run(`MATCH (o:Organization {id: $id}) RETURN o`, { id });
    const record = existing.records[0];
    if (!record) {
      throw new AppError(404, 'NOT_FOUND', 'Organization not found');
    }
    const organization = mapOrganization(record);
    const overrides = parseManualOverrides(record.get('o').properties.manualOverrides);

    const nextName = isFieldOverridden(overrides, 'name') ? organization.name : input.name;
    const nextWebsite = isFieldOverridden(overrides, 'website')
      ? organization.website
      : input.website;
    const nextSector = isFieldOverridden(overrides, 'sector') ? organization.sector : input.sector;

    const result = await session.run(
      `MATCH (o:Organization {id: $id})
       SET o.name = $name,
           o.website = $website,
           o.sector = $sector,
           o.integrationSource = $integration,
           o.updatedAt = datetime()
       RETURN o`,
      {
        id,
        name: nextName,
        website: nextWebsite,
        sector: nextSector,
        integration: input.integration,
      }
    );
    return mapOrganization(result.records[0]!);
  });
}

async function ensureWorksAtByOrganizationName(
  driver: Driver,
  personId: string,
  organizationName: string,
  title?: string
): Promise<void> {
  const orgResult = await upsertOrganizationFromIntegration(driver, {
    integration: 'ingestion',
    name: organizationName.trim(),
  });

  await withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (p:Person {id: $personId})
       MATCH (o:Organization {id: $organizationId})
       MERGE (p)-[r:WORKS_AT]->(o)
       SET r.title = coalesce($title, r.title),
           r.updatedAt = datetime()
       RETURN p, o`,
      {
        personId,
        organizationId: orgResult.organization.id,
        title: title?.trim() || null,
      }
    );
    if (result.records.length === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Person or organization not found');
    }
  });
}

export async function resolvePersonIdForRelationship(
  driver: Driver,
  personId?: string,
  email?: string,
  name?: string
): Promise<string | null> {
  if (personId) {
    return personId;
  }
  const person = await findPersonByEmailOrName(driver, email, name);
  return person?.id ?? null;
}

export async function resolveOrganizationIdForRelationship(
  driver: Driver,
  organizationName?: string
): Promise<string | null> {
  if (!organizationName?.trim()) {
    return null;
  }
  const organization = await findOrganizationByName(driver, organizationName);
  return organization?.id ?? null;
}

export async function ingestRelationship(
  driver: Driver,
  input: {
    fromPersonId?: string;
    toPersonId?: string;
    fromEmail?: string;
    fromName?: string;
    toEmail?: string;
    toName?: string;
    toOrganizationName?: string;
    kind: GraphRelationshipKind;
  }
): Promise<{ outcome: 'created' | 'exists' | 'skipped'; fromId: string | null }> {
  const fromId = await resolvePersonIdForRelationship(
    driver,
    input.fromPersonId,
    input.fromEmail,
    input.fromName
  );
  if (!fromId) {
    return { outcome: 'skipped', fromId: null };
  }

  let toId = input.toPersonId ?? null;
  if (!toId) {
    toId = await resolvePersonIdForRelationship(driver, undefined, input.toEmail, input.toName);
  }
  if (!toId && input.toOrganizationName) {
    toId = await resolveOrganizationIdForRelationship(driver, input.toOrganizationName);
  }
  if (!toId) {
    return { outcome: 'skipped', fromId };
  }

  const outcome = await createRelationship(driver, fromId, toId, input.kind, true);
  return { outcome, fromId };
}
