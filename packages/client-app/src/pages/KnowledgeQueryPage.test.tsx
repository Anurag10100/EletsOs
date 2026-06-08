import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { KnowledgeQueryPage } from './KnowledgeQueryPage';
import { renderWithAntd } from '../test/renderWithRouter';

const notificationState = {
  notifications: [],
  unreadCount: 0,
  isConnected: false,
  markRead: vi.fn(async () => undefined),
  refresh: vi.fn(async () => undefined),
};

vi.mock('../notifications/NotificationContext', () => ({
  useNotifications: () => notificationState,
}));

vi.mock('../memory/api', () => ({
  submitKnowledgeQuery: vi.fn(async () => ({
    mode: 'sync',
    sessionId: 'session-1',
    answer: 'The summit focused on digital banking.',
    citations: [{ memoryItemId: 'mem-1', title: 'Summit notes', score: 0.88 }],
    empty: false,
    ambiguous: false,
  })),
}));

describe('KnowledgeQueryPage', () => {
  it('renders the ask interface', () => {
    renderWithAntd(
      <MemoryRouter>
        <KnowledgeQueryPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Ask Organizational Memory')).toBeInTheDocument();
    expect(screen.getByLabelText('Your question')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask' })).toBeInTheDocument();
  });
});
