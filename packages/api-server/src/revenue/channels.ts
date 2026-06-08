/** Redis pub/sub channel for revenue forecast and risk events. */
export const REVENUE_EVENTS_CHANNEL = 'eletsos:revenue:events';

export interface ForecastUpdatedEvent {
  type: 'ForecastUpdated';
  eventId: string;
  eventTitle: string;
  weightedAmount: number;
  bestCaseAmount: number;
  worstCaseAmount: number;
  revenueTarget: number | null;
  gapToTarget: number | null;
  calculatedAt: string;
}

export interface RevenueRiskAlertEvent {
  type: 'RevenueRiskAlert';
  eventId: string;
  eventTitle: string;
  weightedAmount: number;
  revenueTarget: number;
  thresholdRatio: number;
  gapToTarget: number;
  message: string;
  alertedAt: string;
}

export type RevenueLifecycleEvent = ForecastUpdatedEvent | RevenueRiskAlertEvent;
