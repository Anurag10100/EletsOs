export const DEAL_STAGES = [
  'prospecting',
  'qualified',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;

export type DealStage = (typeof DEAL_STAGES)[number];

export const ACTIVE_PIPELINE_STAGES: DealStage[] = [
  'prospecting',
  'qualified',
  'proposal',
  'negotiation',
];

export interface DealRecord {
  id: string;
  name: string;
  eventId: string | null;
  eventTitle: string | null;
  organizationId: string | null;
  organizationName: string | null;
  hubspotDealId: string | null;
  stage: DealStage;
  amount: string | null;
  ownerId: string | null;
  ownerName: string | null;
  lastActivityAt: string;
  closedAt: string | null;
  stale: boolean;
  hasOpenConflict: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DealSyncConflict {
  id: string;
  dealId: string;
  fieldName: string;
  localValue: unknown;
  remoteValue: unknown;
  status: 'open' | 'resolved';
  resolvedValue: unknown | null;
  resolvedSource: 'local' | 'remote' | 'manual' | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface PipelineFilters {
  eventId?: string;
  ownerId?: string;
  stage?: DealStage;
  amountMin?: number;
  amountMax?: number;
  includeClosed?: boolean;
}

export function isDealStage(value: string): value is DealStage {
  return (DEAL_STAGES as readonly string[]).includes(value);
}

export function stageLabel(stage: DealStage): string {
  return stage.charAt(0).toUpperCase() + stage.slice(1);
}
