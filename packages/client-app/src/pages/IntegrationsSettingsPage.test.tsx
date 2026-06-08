import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { IntegrationsSettingsPage } from './IntegrationsSettingsPage';

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { role: 'admin', displayName: 'Admin User' },
    logout: vi.fn(),
  }),
}));

const syncRow = {
  integration: 'hubspot',
  lastSyncedAt: '2026-06-08T10:00:00Z',
  cursor: null,
  healthy: true,
  lastError: null,
  updatedAt: '2026-06-08T10:00:00Z',
};

vi.mock('../integrations/api', () => ({
  listIntegrationSyncStatus: vi.fn(async () => [syncRow]),
  getHubspotIntegrationStatus: vi.fn(async () => ({
    connection: { connected: false, accountRef: null, expiresAt: null },
    sync: syncRow,
  })),
  getGmailIntegrationStatus: vi.fn(async () => ({
    connection: { connected: false, accountRef: null, expiresAt: null },
    sync: null,
  })),
  getZohoIntegrationStatus: vi.fn(async () => ({
    connection: { connected: false, accountRef: null, expiresAt: null },
    sync: null,
    forms: [],
  })),
  getLinkedInIntegrationStatus: vi.fn(async () => ({
    connection: { connected: false, accountRef: null, expiresAt: null },
    sync: null,
    rateLimit: { healthy: true, recentThrottleCount: 0, events: [] },
  })),
  getWhatsappIntegrationStatus: vi.fn(async () => ({
    connection: {
      connected: false,
      phoneNumberId: null,
      displayPhoneNumber: null,
      businessAccountId: null,
    },
    sync: null,
    webhook: {
      webhookUrl: 'http://localhost:4100/webhooks/whatsapp',
      verifyTokenConfigured: false,
      limitations: ['Webhook-only history'],
    },
  })),
}));

describe('IntegrationsSettingsPage', () => {
  it('renders integration sync status for admins', async () => {
    render(
      <MemoryRouter>
        <IntegrationsSettingsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('hubspot')).toBeInTheDocument();
    expect(screen.getByText('Healthy')).toBeInTheDocument();
  });
});
