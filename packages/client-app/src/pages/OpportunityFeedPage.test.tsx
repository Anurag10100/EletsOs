import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { OpportunityFeedPage } from './OpportunityFeedPage';

vi.mock('../opportunities/api', () => ({
  listOpportunities: vi.fn(async () => ({
    opportunities: [
      {
        id: 'opp-1',
        title: 'BFSI summit demand',
        vertical: 'BFSI',
        summary: 'Strong sponsor interest',
        confidence: 0.82,
        status: 'active',
        recommendedAction: 'Host a roundtable',
        resurfacedAt: null,
        createdAt: '2026-06-08T00:00:00Z',
        updatedAt: '2026-06-08T00:00:00Z',
        signalCount: 2,
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  })),
}));

describe('OpportunityFeedPage', () => {
  it('renders the opportunity feed', async () => {
    render(
      <MemoryRouter>
        <OpportunityFeedPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('BFSI summit demand')).toBeInTheDocument();
    expect(screen.getByText('1 opportunity')).toBeInTheDocument();
  });
});
