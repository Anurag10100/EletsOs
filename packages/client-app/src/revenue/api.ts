import { apiClient } from '../api/client';

export interface EventForecastView {
  eventId: string;
  eventTitle: string;
  revenueTarget: number | null;
  weightedAmount: number;
  bestCaseAmount: number;
  worstCaseAmount: number;
  gapToTarget: number | null;
  gapPercent: number | null;
  calculatedAt: string | null;
  atRisk: boolean;
}

export interface RevenueForecastView {
  riskThresholdRatio: number;
  events: EventForecastView[];
  portfolio: {
    weightedAmount: number;
    bestCaseAmount: number;
    worstCaseAmount: number;
    revenueTarget: number | null;
    gapToTarget: number | null;
    atRisk: boolean;
  };
  riskAlerts: Array<{
    eventId: string;
    eventTitle: string;
    weightedAmount: number;
    revenueTarget: number;
    gapToTarget: number;
    message: string;
  }>;
}

export async function getRevenueForecast(): Promise<RevenueForecastView> {
  const response = await apiClient.request<{ forecast: RevenueForecastView }>(
    '/api/v1/revenue/forecast'
  );
  return response.forecast;
}
