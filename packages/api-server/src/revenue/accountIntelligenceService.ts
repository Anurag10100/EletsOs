import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import { getOrganizationById } from '../graph/organizationRepository.js';
import { getGraphNodeById } from '../graph/nodeRepository.js';
import { listMemoryItemsForEntity } from '../memory/memoryItemLinkRepository.js';
import { listDealsByOrganization } from '../deals/dealRepository.js';
import { getOrganizationSponsorScore } from './sponsorScoreRepository.js';
import { listWarmIntroductionsForOrganization } from './warmIntroductionRepository.js';
import type { SponsorScore, WarmIntroduction } from './sponsorScoreTypes.js';
import type { DealRecord } from '../deals/types.js';
import type { EngagementHistoryItem } from '../graph/types.js';

export interface AccountIntelligenceView {
  organizationId: string;
  name: string;
  sector: string | null;
  website: string | null;
  sponsorScore: SponsorScore | null;
  historicalDeals: DealRecord[];
  openPipelineDeals: DealRecord[];
  eventParticipation: EngagementHistoryItem[];
  warmIntroductions: WarmIntroduction[];
  memoryItems: Array<{
    memoryItemId: string;
    title: string;
    contentType: string;
    confirmed: boolean;
  }>;
}

export async function getAccountIntelligence(
  driver: Driver,
  pool: pg.Pool,
  organizationId: string
): Promise<AccountIntelligenceView | null> {
  const organization = await getOrganizationById(driver, organizationId);
  if (!organization) {
    return null;
  }

  const [sponsorScore, deals, node, memoryItems, warmIntroductions] = await Promise.all([
    getOrganizationSponsorScore(driver, organizationId),
    listDealsByOrganization(pool, organizationId),
    getGraphNodeById(driver, organizationId),
    listMemoryItemsForEntity(pool, organizationId),
    listWarmIntroductionsForOrganization(driver, organizationId),
  ]);

  const openPipelineDeals = deals.filter((deal) => !['won', 'lost'].includes(deal.stage));

  return {
    organizationId,
    name: organization.name,
    sector: organization.sector,
    website: organization.website,
    sponsorScore,
    historicalDeals: deals,
    openPipelineDeals,
    eventParticipation: node?.engagementHistory ?? [],
    warmIntroductions,
    memoryItems,
  };
}
