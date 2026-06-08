import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ContentLibraryPage } from './ContentLibraryPage';

vi.mock('../memory/api', () => ({
  listMemoryContentTypes: vi.fn(async () => ['document', 'email']),
  listMemoryItems: vi.fn(async () => ({
    items: [
      {
        id: 'mem-1',
        title: 'Summit notes',
        contentType: 'document',
        source: 'upload',
        contentAt: '2026-06-01T00:00:00Z',
        processingStatus: 'ready',
        createdAt: '2026-06-08T00:00:00Z',
        updatedAt: '2026-06-08T00:00:00Z',
        links: [],
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  })),
}));

describe('ContentLibraryPage', () => {
  it('renders the content library', async () => {
    render(
      <MemoryRouter>
        <ContentLibraryPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Summit notes')).toBeInTheDocument();
    expect(screen.getByText('1 item')).toBeInTheDocument();
  });
});
