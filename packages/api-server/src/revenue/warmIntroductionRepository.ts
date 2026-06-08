import type { Driver } from 'neo4j-driver';
import { nodeToString, withNeo4jSession } from '../graph/types.js';
import type { WarmIntroduction } from './sponsorScoreTypes.js';

export async function listWarmIntroductionsForOrganization(
  driver: Driver,
  organizationId: string
): Promise<WarmIntroduction[]> {
  return withNeo4jSession(driver, async (session) => {
    const result = await session.run(
      `MATCH (o:Organization {id: $organizationId})<-[:WORKS_AT]-(prospect:Person)
       MATCH (contact:Person)-[k:RELATED_TO]->(prospect)
       WHERE k.kind IN ['knows', 'introduced']
       RETURN contact.id AS contactId,
              contact.name AS contactName,
              prospect.name AS prospectName,
              k.kind AS connectionKind
       ORDER BY contact.name
       LIMIT 25`,
      { organizationId }
    );

    return result.records.map((record) => {
      const connectionKind = String(record.get('connectionKind'));
      const contactName = String(record.get('contactName'));
      const prospectName = String(record.get('prospectName'));
      return {
        contactId: String(record.get('contactId')),
        contactName,
        prospectName,
        connectionKind,
        connectionSummary:
          connectionKind === 'introduced'
            ? `${contactName} previously introduced ${prospectName}`
            : `${contactName} knows ${prospectName}`,
      };
    });
  });
}
