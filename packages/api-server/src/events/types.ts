export const EVENT_DRAFT_SECTIONS = [
  'market_analysis',
  'programme_plan',
  'stakeholder_map',
  'commercial_plan',
  'overview',
] as const;

export type EventDraftSectionKey = (typeof EVENT_DRAFT_SECTIONS)[number];

export type EventDraftStatus = 'pending' | 'ready' | 'activated' | 'discarded';

export interface EventDraftSection {
  content: string;
  sources: string[];
  manuallyEdited: boolean;
  generatedAt: string | null;
}

export interface EventDraftSummary {
  id: string;
  title: string;
  vertical: string;
  geographicFocus: string | null;
  targetDate: string | null;
  status: EventDraftStatus;
  sourceOpportunityId: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EventDraftDetail extends EventDraftSummary {
  context: Record<string, unknown>;
  generationError: string | null;
  sections: Record<EventDraftSectionKey, EventDraftSection | null>;
}

export function isEventDraftSectionKey(value: string): value is EventDraftSectionKey {
  return (EVENT_DRAFT_SECTIONS as readonly string[]).includes(value);
}

export function isEventDraftStatus(value: string): value is EventDraftStatus {
  return value === 'pending' || value === 'ready' || value === 'activated' || value === 'discarded';
}

export function sectionLabel(key: EventDraftSectionKey): string {
  switch (key) {
    case 'market_analysis':
      return 'Market Analysis';
    case 'programme_plan':
      return 'Programme Plan';
    case 'stakeholder_map':
      return 'Stakeholder Map';
    case 'commercial_plan':
      return 'Commercial Plan';
    case 'overview':
      return 'Overview';
  }
}
