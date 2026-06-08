import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NotificationBell } from './NotificationBell';
import { renderWithAntd } from '../test/renderWithRouter';

vi.mock('../notifications/NotificationContext', () => ({
  useNotifications: () => ({
    notifications: [
      {
        id: '1',
        userId: 'user-1',
        type: 'system.ping',
        payload: { message: 'Pipeline update ready' },
        status: 'delivered' as const,
        createdAt: '2026-06-08T00:00:00Z',
        readAt: null,
      },
    ],
    unreadCount: 1,
    isConnected: true,
    markRead: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('NotificationBell', () => {
  it('shows unread badge and notification panel', async () => {
    renderWithAntd(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    );
    expect(screen.getByRole('button', { name: /Notifications, 1 unread/i })).toBeInTheDocument();
    screen.getByRole('button', { name: /Notifications, 1 unread/i }).click();
    expect(await screen.findByText('Pipeline update ready')).toBeInTheDocument();
  });
});
