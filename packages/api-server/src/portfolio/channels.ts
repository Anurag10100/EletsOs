/** Redis pub/sub channel for portfolio dashboard updates. */
export const PORTFOLIO_EVENTS_CHANNEL = 'eletsos:portfolio:events';

export interface PortfolioUpdatedEvent {
  type: 'PortfolioUpdated';
  refreshedAt: string;
  reason:
    | 'RiskFlagCreated'
    | 'RiskFlagResolved'
    | 'RevenueRiskAlert'
    | 'ForecastUpdated'
    | 'EventActivated'
    | 'cache_miss';
}
