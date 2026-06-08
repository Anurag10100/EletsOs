import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import { findPersonByEmailOrName } from '../graph/ingestionRepository.js';
import { getOrganizationById } from '../graph/organizationRepository.js';
import { getPersonById } from '../graph/personRepository.js';
import { addMemoryItemLink } from './memoryItemLinkRepository.js';
import type { MemoryEntityType } from './types.js';

export interface ParticipantHint {
  email?: string;
  name?: string;
}

export interface ProposedEntityLink {
  entityId: string;
  entityType: MemoryEntityType;
  entityName: string;
  matchReason: string;
}

export async function resolveEntityName(
  neo4j: Driver,
  entityId: string,
  entityType: MemoryEntityType
): Promise<string | null> {
  if (entityType === 'person') {
    const person = await getPersonById(neo4j, entityId);
    return person?.name ?? null;
  }
  if (entityType === 'organization') {
    const organization = await getOrganizationById(neo4j, entityId);
    return organization?.name ?? null;
  }
  return null;
}

/** Proposes entity links from participant emails/names found in ingested content. */
export async function proposeEntityLinksFromParticipants(
  neo4j: Driver,
  participants: ParticipantHint[]
): Promise<ProposedEntityLink[]> {
  const proposals: ProposedEntityLink[] = [];
  const seen = new Set<string>();

  for (const participant of participants) {
    const person = await findPersonByEmailOrName(neo4j, participant.email, participant.name);
    if (!person || seen.has(person.id)) {
      continue;
    }
    seen.add(person.id);
    proposals.push({
      entityId: person.id,
      entityType: 'person',
      entityName: person.name,
      matchReason: participant.email ? `Matched email ${participant.email}` : `Matched name ${participant.name}`,
    });
  }

  return proposals;
}

export async function applyProposedLinks(
  pool: pg.Pool,
  memoryItemId: string,
  proposals: ProposedEntityLink[]
): Promise<void> {
  for (const proposal of proposals) {
    await addMemoryItemLink(pool, {
      memoryItemId,
      entityId: proposal.entityId,
      entityType: proposal.entityType,
      confirmed: false,
    });
  }
}

export async function applyConfirmedLinks(
  pool: pg.Pool,
  memoryItemId: string,
  links: Array<{ entityId: string; entityType: MemoryEntityType }>
): Promise<void> {
  for (const link of links) {
    await addMemoryItemLink(pool, {
      memoryItemId,
      entityId: link.entityId,
      entityType: link.entityType,
      confirmed: true,
    });
  }
}

export async function validateEntityExists(
  neo4j: Driver,
  entityId: string,
  entityType: MemoryEntityType
): Promise<boolean> {
  if (entityType === 'person') {
    return (await getPersonById(neo4j, entityId)) !== null;
  }
  if (entityType === 'organization') {
    return (await getOrganizationById(neo4j, entityId)) !== null;
  }
  return false;
}
