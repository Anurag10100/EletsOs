import type { DealStage } from './types.js';

const HUBSPOT_STAGE_MAP: Record<string, DealStage> = {
  appointmentscheduled: 'prospecting',
  qualifiedtobuy: 'qualified',
  presentationscheduled: 'proposal',
  decisionmakerboughtin: 'negotiation',
  contractsent: 'negotiation',
  closedwon: 'won',
  closedlost: 'lost',
};

export function mapHubspotStage(raw: string | null | undefined): DealStage {
  if (!raw) {
    return 'prospecting';
  }
  const normalized = raw.toLowerCase().replace(/[\s_-]/g, '');
  return HUBSPOT_STAGE_MAP[normalized] ?? 'prospecting';
}

export function mapStageToHubspot(stage: DealStage): string {
  switch (stage) {
    case 'prospecting':
      return 'appointmentscheduled';
    case 'qualified':
      return 'qualifiedtobuy';
    case 'proposal':
      return 'presentationscheduled';
    case 'negotiation':
      return 'decisionmakerboughtin';
    case 'won':
      return 'closedwon';
    case 'lost':
      return 'closedlost';
    default:
      return 'appointmentscheduled';
  }
}
