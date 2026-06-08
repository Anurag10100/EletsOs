import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { EntityProfilePage } from './EntityProfilePage';
import { renderWithAntd } from '../test/renderWithRouter';

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ user: { role: 'admin' }, isAuthenticated: true, isLoading: false }),
}));

vi.mock('../memory/api', () => ({
  listEntityMemoryItems: vi.fn(async () => []),
}));

vi.mock('../graph/api', () => ({
  getGraphNode: vi.fn(async () => ({
    entityType: 'person',
    id: 'person-1',
    name: 'Anita Sharma',
    updatedAt: '2026-06-08T00:00:00Z',
    isStale: false,
    properties: { email: 'anita@example.com', title: 'Director' },
    topics: [{ id: 'topic-1', name: 'AI' }],
    worksAt: [],
    associatedPeople: [],
    relationships: [],
    engagementHistory: [],
  })),
  listTopics: vi.fn(async () => [{ id: 'topic-1', name: 'AI' }]),
  listEvents: vi.fn(async () => []),
  assignTopicTag: vi.fn(),
  removeTopicTag: vi.fn(),
  createTopic: vi.fn(),
  createEvent: vi.fn(),
  createRelationship: vi.fn(),
  deleteRelationship: vi.fn(),
  updatePerson: vi.fn(),
  updateOrganization: vi.fn(),
  deletePerson: vi.fn(),
  deleteOrganization: vi.fn(),
}));

describe('EntityProfilePage', () => {
  it('renders an entity profile', async () => {
    renderWithAntd(
      <MemoryRouter initialEntries={['/directory/person/person-1']}>
        <Routes>
          <Route path="/directory/:entityType/:id" element={<EntityProfilePage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole('heading', { name: 'Anita Sharma' })).toBeInTheDocument();
    expect(screen.getByText('Topic tags')).toBeInTheDocument();
    expect(screen.getByText('Engagement history')).toBeInTheDocument();
  });
});
