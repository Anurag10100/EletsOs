import { apiClient } from '../api/client';
import type { DealStage } from '../deals/api';

export interface SponsorScore {
  likelihood: number;
  budgetMin: number | null;
  budgetMax: number | null;
  timing: string;
  signals: string[];
  confidence: 'high' | 'low';
  updatedAt: string | null;
}

export interface AccountIntelligenceView {
  organizationId: string;
  name: string;
  sector: string | null;
  website: string | null;
  sponsorScore: SponsorScore | null;
  historicalDeals: Array<{
    id: string;
    name: string;
    stage: DealStage;
    amount: string | null;
    eventTitle: string | null;
    closedAt: string | null;
  }>;
  openPipelineDeals: Array<{
    id: string;
    name: string;
    stage: DealStage;
    amount: string | null;
    eventTitle: string | null;
  }>;
  eventParticipation: Array<{
    eventId: string;
    eventName: string;
    eventDate: string | null;
    role: string;
    viaPersonName?: string | null;
  }>;
  warmIntroductions: Array<{
    contactId: string;
    contactName: string;
    prospectName: string;
    connectionKind: string;
    connectionSummary: string;
  }>;
  memoryItems: Array<{
    memoryItemId: string;
    title: string;
    contentType: string;
    confirmed: boolean;
  }>;
}

export async function getAccountIntelligence(
  organizationId: string
): Promise<AccountIntelligenceView> {
  const response = await apiClient.request<{ intelligence: AccountIntelligenceView }>(
    `/api/v1/accounts/${organizationId}/intelligence`
  );
  return response.intelligence;
}
