import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PortfolioDashboardPage } from './PortfolioDashboardPage';

vi.mock('../portfolio/api', () => ({
  listRecommendations: vi.fn(async () => []),
  getPortfolioDashboard: vi.fn(async () => ({
    refreshedAt: '2026-06-08T12:00:00.000Z',
    events: [
      {
        eventId: 'event-1',
        title: 'BFSI Forum',
        eventDate: '2026-09-15',
        revenueTarget: 500000,
        weightedForecast: 250000,
        gapToTarget: 250000,
        pipelinePercent: 50,
        taskCompletionPercent: 40,
        tasksCompleted: 2,
        tasksTotal: 5,
        activeRiskFlags: 1,
        highestRiskSeverity: 'high',
        atRiskRevenue: true,
      },
    ],
  })),
}));

vi.mock('../portfolio/usePortfolioLiveRefresh', () => ({
  usePortfolioLiveRefresh: vi.fn(),
}));

vi.mock('../portfolio/useBriefingLiveRefresh', () => ({
  useBriefingLiveRefresh: vi.fn(),
}));

describe('PortfolioDashboardPage', () => {
  it('renders active event cards with risk indicators', async () => {
    render(
      <MemoryRouter>
        <PortfolioDashboardPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('BFSI Forum')).toBeInTheDocument();
    expect(screen.getByText(/1 active risk flag/i)).toBeInTheDocument();
    expect(screen.getByText(/Last refreshed/i)).toBeInTheDocument();
  });
});
