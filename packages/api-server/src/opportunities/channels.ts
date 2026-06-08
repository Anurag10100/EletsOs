/** Redis pub/sub channel for opportunity lifecycle events. */
export const OPPORTUNITY_EVENTS_CHANNEL = 'eletsos:opportunity:events';

export type OpportunityEventType = 'OpportunityCreated' | 'OpportunityUpdated';

export interface OpportunityLifecycleEvent {
  type: OpportunityEventType;
  opportunityId: string;
  at: string;
}
