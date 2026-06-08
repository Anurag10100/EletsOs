import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AccountIntelligencePage } from './AccountIntelligencePage';

vi.mock('../accounts/api', () => ({
  getAccountIntelligence: vi.fn(async () => ({
    organizationId: 'org-1',
    name: 'Acme Bank',
    sector: 'BFSI',
    website: 'https://acme.example',
    sponsorScore: {
      likelihood: 0.8,
      budgetMin: 100000,
      budgetMax: 300000,
      timing: 'Reach out before Q3 planning',
      signals: ['Open pipeline deal', 'Past sponsor'],
      confidence: 'low',
      updatedAt: '2026-06-08T00:00:00Z',
    },
    historicalDeals: [],
    openPipelineDeals: [
      {
        id: 'deal-1',
        name: 'Anchor Sponsor',
        stage: 'qualified',
        amount: '250000',
        eventTitle: 'BFSI Forum',
        closedAt: null,
      },
    ],
    eventParticipation: [],
    warmIntroductions: [],
    memoryItems: [],
  })),
}));

describe('AccountIntelligencePage', () => {
  it('renders sponsor score and pipeline sections', async () => {
    render(
      <MemoryRouter initialEntries={['/accounts/org-1']}>
        <Routes>
          <Route path="/accounts/:orgId" element={<AccountIntelligencePage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Acme Bank' })).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText(/Low-confidence score/)).toBeInTheDocument();
    expect(screen.getByText('Anchor Sponsor')).toBeInTheDocument();
  });
});
