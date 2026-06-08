import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PipelinePage } from './PipelinePage';

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', displayName: 'Sales User', role: 'user' },
    logout: vi.fn(),
  }),
}));

vi.mock('../deals/api', () => ({
  PIPELINE_STAGES: ['prospecting', 'qualified', 'proposal', 'negotiation'],
  STAGE_LABELS: {
    prospecting: 'Prospecting',
    qualified: 'Qualified',
    proposal: 'Proposal',
    negotiation: 'Negotiation',
    won: 'Won',
    lost: 'Lost',
  },
  listPipelineDeals: vi.fn(async () => ({
    stages: ['prospecting', 'qualified', 'proposal', 'negotiation'],
    deals: [
      {
        id: 'deal-1',
        name: 'Anchor Sponsor',
        eventId: 'event-1',
        eventTitle: 'BFSI Forum',
        organizationId: 'org-1',
        organizationName: null,
        stage: 'qualified',
        amount: '250000',
        ownerId: 'user-1',
        ownerName: 'Sales User',
        lastActivityAt: '2026-06-08T00:00:00Z',
        closedAt: null,
        stale: false,
        hasOpenConflict: false,
        createdAt: '2026-06-08T00:00:00Z',
        updatedAt: '2026-06-08T00:00:00Z',
      },
    ],
    staleDays: 14,
  })),
  listActiveEvents: vi.fn(async () => [{ id: 'event-1', title: 'BFSI Forum', vertical: 'BFSI', eventDate: null }]),
  listSponsorOrganizations: vi.fn(async () => [{ id: 'org-1', name: 'Acme Bank', sector: 'BFSI' }]),
  getDeal: vi.fn(),
  createDeal: vi.fn(),
  updateDealStage: vi.fn(),
  resolveDealConflict: vi.fn(),
}));

describe('PipelinePage', () => {
  it('renders the pipeline with deal cards', async () => {
    render(
      <MemoryRouter>
        <PipelinePage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Anchor Sponsor')).toBeInTheDocument();
    expect(screen.getByText('Revenue Pipeline')).toBeInTheDocument();
  });
});
