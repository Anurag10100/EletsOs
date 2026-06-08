import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EventDraftListPage } from './EventDraftListPage';

vi.mock('../events/api', () => ({
  listEventDrafts: vi.fn(async () => [
    {
      id: 'draft-1',
      title: 'BFSI Innovation Forum',
      vertical: 'BFSI',
      geographicFocus: null,
      targetDate: null,
      status: 'ready',
      sourceOpportunityId: null,
      createdBy: null,
      createdAt: '2026-06-08T00:00:00Z',
      updatedAt: '2026-06-08T00:00:00Z',
    },
  ]),
}));

describe('EventDraftListPage', () => {
  it('renders the event draft list', async () => {
    render(
      <MemoryRouter>
        <EventDraftListPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('BFSI Innovation Forum')).toBeInTheDocument();
  });
});
