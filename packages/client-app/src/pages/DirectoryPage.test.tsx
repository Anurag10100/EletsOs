import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DirectoryPage } from './DirectoryPage';
import { renderWithProviders } from '../test/renderWithRouter';

vi.mock('../graph/api', () => ({
  searchDirectory: vi.fn(async () => []),
  listPeopleDirectory: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 })),
  listOrganizationsDirectory: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 20 })),
  listTopics: vi.fn(async () => []),
  createPerson: vi.fn(),
  createOrganization: vi.fn(),
}));

describe('DirectoryPage', () => {
  it('renders the ecosystem directory shell', async () => {
    renderWithProviders(
      <MemoryRouter>
        <DirectoryPage />
      </MemoryRouter>
    );
    expect(await screen.findByRole('heading', { name: 'Ecosystem Directory' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'People' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Name, email, title, organization…')).toBeInTheDocument();
  });
});
