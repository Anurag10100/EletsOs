import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DuplicatesPage } from './DuplicatesPage';
import { renderWithAntd } from '../test/renderWithRouter';

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ user: { role: 'manager' }, isAuthenticated: true, isLoading: false }),
}));

vi.mock('../graph/api', () => ({
  listDuplicateCandidates: vi.fn(async () => [
    {
      id: 'dup-1',
      entityType: 'person',
      nodeIdA: 'person-1',
      nodeIdB: 'person-2',
      matchScore: 0.95,
      status: 'pending',
      createdAt: '2026-06-08T00:00:00Z',
    },
  ]),
  getDuplicateComparison: vi.fn(),
  mergeDuplicateCandidate: vi.fn(),
  dismissDuplicateCandidate: vi.fn(),
}));

describe('DuplicatesPage', () => {
  it('renders the duplicate review queue', async () => {
    renderWithAntd(
      <MemoryRouter initialEntries={['/duplicates']}>
        <Routes>
          <Route path="/duplicates" element={<DuplicatesPage />} />
          <Route path="/duplicates/:id" element={<DuplicatesPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole('heading', { name: 'Duplicate Review Queue' })).toBeInTheDocument();
    expect(screen.getByText('Review pair')).toBeInTheDocument();
  });
});
