import type { Driver } from 'neo4j-driver';
import type { NormalizedLinkedInProfile } from './messages.js';
import { upsertPersonFromIntegration } from '../graph/ingestionRepository.js';
import { withNeo4jSession } from '../graph/types.js';

export async function ingestLinkedInProfile(
  neo4j: Driver,
  message: NormalizedLinkedInProfile
): Promise<{ personId: string; action: 'created' | 'updated' }> {
  const result = await upsertPersonFromIntegration(neo4j, {
    integration: message.integration,
    name: message.name,
    email: message.email ?? message.matchedEmail,
    title: message.headline,
    organizationName: message.organizationName,
  });

  await withNeo4jSession(neo4j, async (session) => {
    await session.run(
      `MATCH (p:Person {id: $personId})
       SET p.linkedinId = $linkedinId,
           p.linkedinUrl = COALESCE($profileUrl, p.linkedinUrl),
           p.updatedAt = datetime()`,
      {
        personId: message.personId ?? result.person.id,
        linkedinId: message.externalId,
        profileUrl: message.profileUrl ?? null,
      }
    );
  });

  return { personId: message.personId ?? result.person.id, action: result.action };
}
