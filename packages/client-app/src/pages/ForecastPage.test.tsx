import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ForecastPage } from './ForecastPage';

vi.mock('../revenue/api', () => ({
  getRevenueForecast: vi.fn(async () => ({
    riskThresholdRatio: 0.7,
    events: [
      {
        eventId: 'event-1',
        eventTitle: 'BFSI Forum',
        revenueTarget: 500000,
        weightedAmount: 150000,
        bestCaseAmount: 300000,
        worstCaseAmount: 75000,
        gapToTarget: 350000,
        gapPercent: 30,
        calculatedAt: '2026-06-08T00:00:00Z',
        atRisk: true,
      },
    ],
    portfolio: {
      weightedAmount: 150000,
      bestCaseAmount: 300000,
      worstCaseAmount: 75000,
      revenueTarget: 500000,
      gapToTarget: 350000,
      atRisk: true,
    },
    riskAlerts: [
      {
        eventId: 'event-1',
        eventTitle: 'BFSI Forum',
        weightedAmount: 150000,
        revenueTarget: 500000,
        gapToTarget: 350000,
        message: 'Weighted forecast is below 70% of target.',
      },
    ],
  })),
}));

vi.mock('../revenue/useForecastLiveRefresh', () => ({
  useForecastLiveRefresh: vi.fn(),
}));

describe('ForecastPage', () => {
  it('renders forecast columns and risk banner', async () => {
    render(
      <MemoryRouter>
        <ForecastPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Revenue Forecast' })).toBeInTheDocument();
    expect(screen.getAllByText('BFSI Forum').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Revenue risk alerts' })).toBeInTheDocument();
    expect(screen.getAllByText(/Below 70% of target/).length).toBeGreaterThan(0);
  });
});
