import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_RISK_THRESHOLD_RATIO,
  getRevenueForecastView,
  recalculateEventForecast,
} from './forecastService.js';

describe('forecastService', () => {
  it('weights deals by stage and sponsor score', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('SELECT stage, amount, organization_id FROM deals')) {
          return {
            rows: [
              { stage: 'qualified', amount: '100000', organization_id: 'org-1' },
              { stage: 'won', amount: '50000', organization_id: 'org-2' },
            ],
          };
        }
        if (sql.includes('DELETE FROM revenue_forecasts')) {
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO revenue_forecasts')) {
          return { rows: [{ calculated_at: '2026-06-08T00:00:00Z' }] };
        }
        if (sql.includes('FROM events WHERE id')) {
          return {
            rows: [
              {
                id: 'event-1',
                title: 'BFSI Forum',
                vertical: 'BFSI',
                status: 'active',
                event_date: null,
                revenue_target: '500000',
                source_draft_id: null,
                lead_user_id: null,
                created_at: '2026-06-08T00:00:00Z',
                updated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        return { rows: [] };
      }),
    };

    const neo4j = {
      session: vi.fn(() => ({
        run: vi.fn(async () => ({
          records: [
            { get: (key: string) => (key === 'id' ? 'org-1' : 0.8) },
            { get: (key: string) => (key === 'id' ? 'org-2' : 1) },
          ],
        })),
        close: vi.fn(async () => undefined),
      })),
    };

    const redisCache = { publish: vi.fn(async () => 1) };

    const snapshot = await recalculateEventForecast(postgres as never, 'event-1', {
      neo4j: neo4j as never,
      redisCache: redisCache as never,
    });

    expect(snapshot.weightedAmount).toBeGreaterThan(0);
    expect(snapshot.bestCaseAmount).toBeGreaterThan(snapshot.weightedAmount);
    expect(redisCache.publish).toHaveBeenCalled();
  });

  it('returns forecast view with risk alerts below threshold', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FROM events e')) {
          return {
            rows: [
              {
                id: 'event-1',
                title: 'BFSI Forum',
                revenue_target: '1000000',
                weighted_amount: '100000',
                best_case_amount: '250000',
                worst_case_amount: '50000',
                calculated_at: '2026-06-08T00:00:00Z',
              },
            ],
          };
        }
        return { rows: [] };
      }),
    };

    const forecast = await getRevenueForecastView(postgres as never, {
      riskThresholdRatio: DEFAULT_RISK_THRESHOLD_RATIO,
    });

    expect(forecast.events[0]?.atRisk).toBe(true);
    expect(forecast.riskAlerts).toHaveLength(1);
    expect(forecast.portfolio.atRisk).toBe(true);
  });
});
