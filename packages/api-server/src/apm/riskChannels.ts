/** Redis pub/sub channel for risk flag lifecycle events. */
export const RISK_EVENTS_CHANNEL = 'eletsos:apm:risk';

export interface RiskFlagCreatedEvent {
  type: 'RiskFlagCreated';
  riskFlagId: string;
  eventId: string;
  taskId: string | null;
  milestoneId: string | null;
  severity: 'low' | 'medium' | 'high';
  reason: string;
  at: string;
}

export interface RiskFlagResolvedEvent {
  type: 'RiskFlagResolved';
  riskFlagId: string;
  eventId: string;
  at: string;
}

export type RiskLifecycleEvent = RiskFlagCreatedEvent | RiskFlagResolvedEvent;
