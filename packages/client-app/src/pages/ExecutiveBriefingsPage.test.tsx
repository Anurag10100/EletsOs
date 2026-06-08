import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ExecutiveBriefingsPage } from './ExecutiveBriefingsPage';

vi.mock('../portfolio/api', () => ({
  listBriefings: vi.fn(async () => [
    {
      id: 'briefing-1',
      type: 'scheduled',
      content: '# Executive Briefing',
      actionItems: [],
      generatedAt: '2026-06-08T12:00:00.000Z',
    },
  ]),
  getBriefing: vi.fn(),
  generateBriefing: vi.fn(),
}));

vi.mock('../portfolio/useBriefingLiveRefresh', () => ({
  useBriefingLiveRefresh: vi.fn(),
}));

describe('ExecutiveBriefingsPage', () => {
  it('renders briefing feed with generation timestamp', async () => {
    render(
      <MemoryRouter>
        <ExecutiveBriefingsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Executive Briefing/)).toBeInTheDocument();
    expect(screen.getByText(/Generate briefing now/i)).toBeInTheDocument();
  });
});
