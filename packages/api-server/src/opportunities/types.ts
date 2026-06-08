export type OpportunityStatus = 'active' | 'in_progress' | 'dismissed' | 'acted_on';

export type OpportunitySortBy = 'recent' | 'confidence';

export interface OpportunitySignalSummary {
  id: string;
  source: string;
  title: string;
  body: string | null;
  vertical: string | null;
  observedAt: string;
}

export interface OpportunitySummary {
  id: string;
  title: string;
  vertical: string | null;
  summary: string | null;
  confidence: number | null;
  status: OpportunityStatus;
  recommendedAction: string | null;
  resurfacedAt: string | null;
  createdAt: string;
  updatedAt: string;
  signalCount: number;
}

export interface OpportunityDetail extends OpportunitySummary {
  dismissReason: string | null;
  dismissedAt: string | null;
  sourceEventDraftId: string | null;
  signals: OpportunitySignalSummary[];
}

export interface OpportunityListFilters {
  status?: OpportunityStatus | 'all';
  vertical?: string;
  confidenceMin?: number;
  confidenceMax?: number;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: OpportunitySortBy;
  page?: number;
  pageSize?: number;
}

export interface PaginatedOpportunities {
  opportunities: OpportunitySummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SignalSourceRecord {
  id: string;
  slug: string;
  displayName: string;
  enabled: boolean;
  healthy: boolean;
  lastError: string | null;
  lastFetchedAt: string | null;
  updatedAt: string;
}

export interface EventDraftRecord {
  id: string;
  title: string;
  vertical: string | null;
  context: Record<string, unknown>;
  sourceOpportunityId: string | null;
  status: string;
  createdAt: string;
}

export function isOpportunityStatus(value: string): value is OpportunityStatus {
  return value === 'active' || value === 'in_progress' || value === 'dismissed' || value === 'acted_on';
}

export function isOpportunitySortBy(value: string): value is OpportunitySortBy {
  return value === 'recent' || value === 'confidence';
}
