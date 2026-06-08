import { describe, expect, it, vi } from 'vitest';
import { getPortfolioDashboard } from './portfolioService.js';

describe('portfolioService', () => {
  it('aggregates active events with task and risk metrics', async () => {
    const postgres = {
      query: vi.fn(async () => ({
        rows: [
          {
            id: 'event-1',
            title: 'BFSI Forum',
            event_date: '2026-09-15',
            revenue_target: '500000',
            tasks_total: '10',
            tasks_completed: '4',
            active_risk_flags: '2',
            highest_risk_severity: '3',
            weighted_amount: '300000',
          },
        ],
      })),
    };

    const redisCache = {
      get: vi.fn(async () => null),
      setex: vi.fn(async () => 'OK'),
    };

    const dashboard = await getPortfolioDashboard(postgres as never, redisCache as never);

    expect(dashboard.events[0]?.taskCompletionPercent).toBe(40);
    expect(dashboard.events[0]?.activeRiskFlags).toBe(2);
    expect(dashboard.events[0]?.highestRiskSeverity).toBe('high');
    expect(redisCache.setex).toHaveBeenCalled();
  });
});
