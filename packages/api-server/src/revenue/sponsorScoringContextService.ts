import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import { getOrganizationById } from '../graph/organizationRepository.js';
import { getGraphNodeById } from '../graph/nodeRepository.js';
import { listMemoryItemsForEntity } from '../memory/memoryItemLinkRepository.js';
import { listDealsByOrganization } from '../deals/dealRepository.js';

export interface SponsorScoringTarget {
  organizationId: string;
  name: string;
  sector: string | null;
  dealCount: number;
  wonDealCount: number;
  openPipelineValue: number;
  eventParticipationCount: number;
  memoryItemCount: number;
  recentDealStages: string[];
  engagementRoles: string[];
}

export async function listSponsorScoringTargets(
  driver: Driver,
  pool: pg.Pool
): Promise<SponsorScoringTarget[]> {
  const orgIdsResult = await pool.query<{ organization_id: string }>(
    `SELECT DISTINCT organization_id
     FROM deals
     WHERE organization_id IS NOT NULL
     UNION
     SELECT DISTINCT entity_id AS organization_id
     FROM memory_item_links
     WHERE entity_type = 'organization'`
  );

  const targets: SponsorScoringTarget[] = [];
  for (const row of orgIdsResult.rows) {
    const organizationId = row.organization_id;
    const organization = await getOrganizationById(driver, organizationId);
    if (!organization) {
      continue;
    }

    const [deals, node, memoryItems] = await Promise.all([
      listDealsByOrganization(pool, organizationId),
      getGraphNodeById(driver, organizationId),
      listMemoryItemsForEntity(pool, organizationId),
    ]);

    const wonDealCount = deals.filter((deal) => deal.stage === 'won').length;
    const openPipelineValue = deals
      .filter((deal) => !['won', 'lost'].includes(deal.stage))
      .reduce((sum, deal) => sum + (deal.amount ? Number(deal.amount) : 0), 0);

    targets.push({
      organizationId,
      name: organization.name,
      sector: organization.sector,
      dealCount: deals.length,
      wonDealCount,
      openPipelineValue,
      eventParticipationCount: node?.engagementHistory.length ?? 0,
      memoryItemCount: memoryItems.length,
      recentDealStages: deals.slice(0, 5).map((deal) => deal.stage),
      engagementRoles: (node?.engagementHistory ?? []).slice(0, 5).map((item) => item.role),
    });
  }

  return targets;
}
