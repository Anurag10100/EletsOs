/** Redis pub/sub channel for executive briefing lifecycle events. */
export const BRIEFING_EVENTS_CHANNEL = 'eletsos:briefing:events';

export interface BriefingReadyEvent {
  type: 'BriefingReady';
  briefingId: string;
  briefingType: 'scheduled' | 'on_demand';
  generatedAt: string;
}

export interface RecommendationCreatedEvent {
  type: 'RecommendationCreated';
  recommendationId: string;
  title: string;
  createdAt: string;
}

export type BriefingLifecycleEvent = BriefingReadyEvent | RecommendationCreatedEvent;
