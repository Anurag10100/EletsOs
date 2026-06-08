import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  connectWhatsapp,
  deleteZohoFormConfig,
  disconnectGmail,
  disconnectHubspot,
  disconnectLinkedIn,
  disconnectWhatsapp,
  disconnectZoho,
  getGmailConnectUrl,
  getGmailIntegrationStatus,
  getHubspotConnectUrl,
  getHubspotIntegrationStatus,
  getLinkedInConnectUrl,
  getLinkedInIntegrationStatus,
  getWhatsappIntegrationStatus,
  getZohoConnectUrl,
  getZohoIntegrationStatus,
  listAvailableZohoForms,
  listIntegrationSyncStatus,
  upsertZohoFormConfig,
  type GmailIntegrationStatus,
  type HubspotIntegrationStatus,
  type IntegrationSyncState,
  type ZohoFormFieldMapping,
  type LinkedInIntegrationStatus,
  type WhatsappIntegrationStatus,
  type ZohoIntegrationStatus,
} from '../integrations/api';

function formatTimestamp(value: string | null): string {
  if (!value) {
    return 'Never';
  }
  return new Date(value).toLocaleString();
}

export function IntegrationsSettingsPage() {
  const { user } = useAuth();
  const [integrations, setIntegrations] = useState<IntegrationSyncState[]>([]);
  const [hubspot, setHubspot] = useState<HubspotIntegrationStatus | null>(null);
  const [gmail, setGmail] = useState<GmailIntegrationStatus | null>(null);
  const [zoho, setZoho] = useState<ZohoIntegrationStatus | null>(null);
  const [whatsapp, setWhatsapp] = useState<WhatsappIntegrationStatus | null>(null);
  const [linkedin, setLinkedin] = useState<LinkedInIntegrationStatus | null>(null);
  const [whatsappAccessToken, setWhatsappAccessToken] = useState('');
  const [whatsappPhoneNumberId, setWhatsappPhoneNumberId] = useState('');
  const [whatsappBusinessAccountId, setWhatsappBusinessAccountId] = useState('');
  const [availableZohoForms, setAvailableZohoForms] = useState<
    Array<{ formId: string; formName: string }>
  >([]);
  const [selectedFormId, setSelectedFormId] = useState('');
  const [fieldMapping, setFieldMapping] = useState<ZohoFormFieldMapping>({
    contactName: 'Name',
    email: 'Email',
    organizationName: 'Company',
    eventAssociation: 'Event',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [disconnectingHubspot, setDisconnectingHubspot] = useState(false);
  const [disconnectingGmail, setDisconnectingGmail] = useState(false);
  const [disconnectingZoho, setDisconnectingZoho] = useState(false);
  const [savingZohoForm, setSavingZohoForm] = useState(false);
  const [connectingWhatsapp, setConnectingWhatsapp] = useState(false);
  const [disconnectingWhatsapp, setDisconnectingWhatsapp] = useState(false);
  const [disconnectingLinkedIn, setDisconnectingLinkedIn] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [rows, hubspotStatus, gmailStatus, zohoStatus, whatsappStatus, linkedinStatus] =
        await Promise.all([
        listIntegrationSyncStatus(),
        getHubspotIntegrationStatus(),
        getGmailIntegrationStatus(),
        getZohoIntegrationStatus(),
        getWhatsappIntegrationStatus(),
        getLinkedInIntegrationStatus(),
      ]);
      setIntegrations(rows);
      setHubspot(hubspotStatus);
      setGmail(gmailStatus);
      setZoho(zohoStatus);
      setWhatsapp(whatsappStatus);
      setLinkedin(linkedinStatus);

      if (zohoStatus.connection.connected) {
        try {
          const forms = await listAvailableZohoForms();
          setAvailableZohoForms(forms);
        } catch {
          setAvailableZohoForms([]);
        }
      } else {
        setAvailableZohoForms([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load integration sync status');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role !== 'admin') {
      setLoading(false);
      return;
    }
    void load();
  }, [load, user?.role]);

  async function handleConnectHubspot() {
    try {
      const url = await getHubspotConnectUrl();
      window.location.href = url;
    } catch {
      setError('Unable to start HubSpot OAuth flow.');
    }
  }

  async function handleDisconnectHubspot() {
    setDisconnectingHubspot(true);
    try {
      await disconnectHubspot();
      await load();
    } catch {
      setError('Unable to disconnect HubSpot.');
    } finally {
      setDisconnectingHubspot(false);
    }
  }

  async function handleConnectGmail() {
    try {
      const url = await getGmailConnectUrl();
      window.location.href = url;
    } catch {
      setError('Unable to start Gmail OAuth flow.');
    }
  }

  async function handleDisconnectGmail() {
    setDisconnectingGmail(true);
    try {
      await disconnectGmail();
      await load();
    } catch {
      setError('Unable to disconnect Gmail.');
    } finally {
      setDisconnectingGmail(false);
    }
  }

  async function handleConnectZoho() {
    try {
      const url = await getZohoConnectUrl();
      window.location.href = url;
    } catch {
      setError('Unable to start Zoho OAuth flow.');
    }
  }

  async function handleDisconnectZoho() {
    setDisconnectingZoho(true);
    try {
      await disconnectZoho();
      await load();
    } catch {
      setError('Unable to disconnect Zoho Forms.');
    } finally {
      setDisconnectingZoho(false);
    }
  }

  async function handleSaveZohoForm() {
    const selected = availableZohoForms.find((form) => form.formId === selectedFormId);
    if (!selected) {
      setError('Select a Zoho form to sync.');
      return;
    }

    setSavingZohoForm(true);
    try {
      await upsertZohoFormConfig({
        formId: selected.formId,
        formName: selected.formName,
        enabled: true,
        pollIntervalSeconds: 900,
        fieldMapping,
      });
      await load();
    } catch {
      setError('Unable to save Zoho form configuration.');
    } finally {
      setSavingZohoForm(false);
    }
  }

  async function handleRemoveZohoForm(formId: string) {
    try {
      await deleteZohoFormConfig(formId);
      await load();
    } catch {
      setError('Unable to remove Zoho form configuration.');
    }
  }

  async function handleConnectWhatsapp() {
    if (!whatsappAccessToken.trim() || !whatsappPhoneNumberId.trim()) {
      setError('WhatsApp access token and phone number ID are required.');
      return;
    }

    setConnectingWhatsapp(true);
    try {
      await connectWhatsapp({
        accessToken: whatsappAccessToken.trim(),
        phoneNumberId: whatsappPhoneNumberId.trim(),
        businessAccountId: whatsappBusinessAccountId.trim() || undefined,
      });
      setWhatsappAccessToken('');
      await load();
    } catch {
      setError('Unable to connect WhatsApp Business.');
    } finally {
      setConnectingWhatsapp(false);
    }
  }

  async function handleConnectLinkedIn() {
    try {
      const url = await getLinkedInConnectUrl();
      window.location.href = url;
    } catch {
      setError('Unable to start LinkedIn OAuth flow.');
    }
  }

  async function handleDisconnectLinkedIn() {
    setDisconnectingLinkedIn(true);
    try {
      await disconnectLinkedIn();
      await load();
    } catch {
      setError('Unable to disconnect LinkedIn.');
    } finally {
      setDisconnectingLinkedIn(false);
    }
  }

  async function handleDisconnectWhatsapp() {
    if (!whatsapp?.connection.phoneNumberId) {
      return;
    }

    setDisconnectingWhatsapp(true);
    try {
      await disconnectWhatsapp(whatsapp.connection.phoneNumberId);
      await load();
    } catch {
      setError('Unable to disconnect WhatsApp Business.');
    } finally {
      setDisconnectingWhatsapp(false);
    }
  }

  if (user?.role !== 'admin') {
    return (
      <section className="page-card">
        <h1>Integrations</h1>
        <p>Admin access is required to view integration sync status.</p>
      </section>
    );
  }

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <h1>Integrations</h1>
          <p className="page-header__subtitle">
            Connect HubSpot, Gmail, Zoho Forms, WhatsApp Business, and LinkedIn, and monitor sync
            health for connected data sources.
          </p>
        </div>
      </header>

      <section className="knowledge-exchange">
        <h2>HubSpot</h2>
        {hubspot ? (
          <div>
            <p>
              Status: {hubspot.connection.connected ? 'Connected' : 'Not connected'}
              {hubspot.sync ? (
                <>
                  {' '}
                  · Last synced {formatTimestamp(hubspot.sync.lastSyncedAt)} ·{' '}
                  {hubspot.sync.healthy ? 'Healthy' : 'Needs attention'}
                </>
              ) : null}
            </p>
            {hubspot.connection.connected ? (
              <button
                type="button"
                disabled={disconnectingHubspot}
                onClick={() => void handleDisconnectHubspot()}
              >
                {disconnectingHubspot ? 'Disconnecting…' : 'Disconnect HubSpot'}
              </button>
            ) : (
              <button type="button" onClick={() => void handleConnectHubspot()}>
                Connect HubSpot
              </button>
            )}
          </div>
        ) : null}
      </section>

      <section className="knowledge-exchange">
        <h2>Gmail</h2>
        {gmail ? (
          <div>
            <p>
              Status: {gmail.connection.connected ? 'Connected' : 'Not connected'}
              {gmail.sync ? (
                <>
                  {' '}
                  · Last synced {formatTimestamp(gmail.sync.lastSyncedAt)} ·{' '}
                  {gmail.sync.healthy ? 'Healthy' : 'Needs attention'}
                </>
              ) : null}
            </p>
            {gmail.sync?.lastError ? (
              <p className="form-error">{gmail.sync.lastError}</p>
            ) : null}
            {gmail.connection.connected ? (
              <button
                type="button"
                disabled={disconnectingGmail}
                onClick={() => void handleDisconnectGmail()}
              >
                {disconnectingGmail ? 'Disconnecting…' : 'Disconnect Gmail'}
              </button>
            ) : (
              <button type="button" onClick={() => void handleConnectGmail()}>
                Connect Gmail
              </button>
            )}
          </div>
        ) : null}
      </section>

      <section className="knowledge-exchange">
        <h2>Zoho Forms</h2>
        {zoho ? (
          <div>
            <p>
              Status: {zoho.connection.connected ? 'Connected' : 'Not connected'}
              {zoho.sync ? (
                <>
                  {' '}
                  · Last synced {formatTimestamp(zoho.sync.lastSyncedAt)} ·{' '}
                  {zoho.sync.healthy ? 'Healthy' : 'Needs attention'}
                </>
              ) : null}
            </p>
            {zoho.sync?.lastError ? <p className="form-error">{zoho.sync.lastError}</p> : null}
            {zoho.connection.connected ? (
              <button
                type="button"
                disabled={disconnectingZoho}
                onClick={() => void handleDisconnectZoho()}
              >
                {disconnectingZoho ? 'Disconnecting…' : 'Disconnect Zoho Forms'}
              </button>
            ) : (
              <button type="button" onClick={() => void handleConnectZoho()}>
                Connect Zoho Forms
              </button>
            )}

            {zoho.connection.connected ? (
              <div style={{ marginTop: '1rem' }}>
                <h3>Form sync configuration</h3>
                <label>
                  Form to sync
                  <select
                    value={selectedFormId}
                    onChange={(event) => setSelectedFormId(event.target.value)}
                  >
                    <option value="">Select a form…</option>
                    {availableZohoForms.map((form) => (
                      <option key={form.formId} value={form.formId}>
                        {form.formName}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="form-grid" style={{ marginTop: '0.75rem' }}>
                  <label>
                    Contact name field
                    <input
                      value={fieldMapping.contactName ?? ''}
                      onChange={(event) =>
                        setFieldMapping((current) => ({
                          ...current,
                          contactName: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    Email field
                    <input
                      value={fieldMapping.email ?? ''}
                      onChange={(event) =>
                        setFieldMapping((current) => ({ ...current, email: event.target.value }))
                      }
                    />
                  </label>
                  <label>
                    Organization field
                    <input
                      value={fieldMapping.organizationName ?? ''}
                      onChange={(event) =>
                        setFieldMapping((current) => ({
                          ...current,
                          organizationName: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    Event association field
                    <input
                      value={fieldMapping.eventAssociation ?? ''}
                      onChange={(event) =>
                        setFieldMapping((current) => ({
                          ...current,
                          eventAssociation: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={savingZohoForm || !selectedFormId}
                  onClick={() => void handleSaveZohoForm()}
                  style={{ marginTop: '0.75rem' }}
                >
                  {savingZohoForm ? 'Saving…' : 'Save form sync'}
                </button>

                {zoho.forms.length > 0 ? (
                  <div className="table-wrap" style={{ marginTop: '1rem' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Form</th>
                          <th>Poll interval</th>
                          <th>Last synced</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {zoho.forms.map((form) => (
                          <tr key={form.formId}>
                            <td>{form.formName}</td>
                            <td>{Math.round(form.pollIntervalSeconds / 60)} min</td>
                            <td>{formatTimestamp(form.lastSyncedAt)}</td>
                            <td>
                              <button
                                type="button"
                                onClick={() => void handleRemoveZohoForm(form.formId)}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="knowledge-exchange">
        <h2>WhatsApp Business</h2>
        {whatsapp ? (
          <div>
            <p>
              Status: {whatsapp.connection.connected ? 'Connected' : 'Not connected'}
              {whatsapp.sync ? (
                <>
                  {' '}
                  · Last synced {formatTimestamp(whatsapp.sync.lastSyncedAt)} ·{' '}
                  {whatsapp.sync.healthy ? 'Healthy' : 'Needs attention'}
                </>
              ) : null}
            </p>
            {whatsapp.sync?.lastError ? (
              <p className="form-error">{whatsapp.sync.lastError}</p>
            ) : null}

            <div className="page-card" style={{ marginTop: '0.75rem' }}>
              <h3>API access limitations</h3>
              <ul>
                {whatsapp.webhook.limitations.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div style={{ marginTop: '0.75rem' }}>
              <p>
                Webhook URL: <code>{whatsapp.webhook.webhookUrl}</code>
              </p>
              <p>
                Verify token configured:{' '}
                {whatsapp.webhook.verifyTokenConfigured ? 'Yes' : 'No — set WHATSAPP_WEBHOOK_VERIFY_TOKEN'}
              </p>
            </div>

            {whatsapp.connection.connected ? (
              <div style={{ marginTop: '0.75rem' }}>
                <p>
                  Phone number ID: {whatsapp.connection.phoneNumberId}
                  {whatsapp.connection.displayPhoneNumber
                    ? ` · ${whatsapp.connection.displayPhoneNumber}`
                    : null}
                </p>
                <button
                  type="button"
                  disabled={disconnectingWhatsapp}
                  onClick={() => void handleDisconnectWhatsapp()}
                >
                  {disconnectingWhatsapp ? 'Disconnecting…' : 'Disconnect WhatsApp'}
                </button>
              </div>
            ) : (
              <div className="form-grid" style={{ marginTop: '0.75rem' }}>
                <label>
                  Permanent access token
                  <input
                    type="password"
                    value={whatsappAccessToken}
                    onChange={(event) => setWhatsappAccessToken(event.target.value)}
                  />
                </label>
                <label>
                  Phone number ID
                  <input
                    value={whatsappPhoneNumberId}
                    onChange={(event) => setWhatsappPhoneNumberId(event.target.value)}
                  />
                </label>
                <label>
                  Business account ID (optional)
                  <input
                    value={whatsappBusinessAccountId}
                    onChange={(event) => setWhatsappBusinessAccountId(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  disabled={connectingWhatsapp}
                  onClick={() => void handleConnectWhatsapp()}
                >
                  {connectingWhatsapp ? 'Connecting…' : 'Connect WhatsApp Business'}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </section>

      <section className="knowledge-exchange">
        <h2>LinkedIn</h2>
        {linkedin ? (
          <div>
            <p>
              Status: {linkedin.connection.connected ? 'Connected' : 'Not connected'}
              {linkedin.sync ? (
                <>
                  {' '}
                  · Last synced {formatTimestamp(linkedin.sync.lastSyncedAt)} ·{' '}
                  {linkedin.sync.healthy ? 'Healthy' : 'Needs attention'}
                </>
              ) : null}
            </p>
            <p>
              Rate limit health:{' '}
              {linkedin.rateLimit.healthy ? 'Within quota' : 'Throttled recently'} (
              {linkedin.rateLimit.recentThrottleCount} throttle events in the last hour)
            </p>
            {linkedin.sync?.lastError ? (
              <p className="form-error">{linkedin.sync.lastError}</p>
            ) : null}
            {linkedin.connection.connected ? (
              <button
                type="button"
                disabled={disconnectingLinkedIn}
                onClick={() => void handleDisconnectLinkedIn()}
              >
                {disconnectingLinkedIn ? 'Disconnecting…' : 'Disconnect LinkedIn'}
              </button>
            ) : (
              <button type="button" onClick={() => void handleConnectLinkedIn()}>
                Connect LinkedIn
              </button>
            )}
            <p className="page-header__subtitle" style={{ marginTop: '0.75rem' }}>
              Read-only integration — profiles and organization activity signals feed the Ecosystem
              Graph and Opportunity Engine. No writes are made to LinkedIn.
            </p>
          </div>
        ) : null}
      </section>

      {loading ? <p>Loading sync status…</p> : null}
      {error ? <p className="form-error">{error}</p> : null}

      {!loading && !error && integrations.length === 0 ? (
        <p>No integration sync activity recorded yet.</p>
      ) : null}

      {!loading && integrations.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Integration</th>
                <th>Last synced</th>
                <th>Status</th>
                <th>Last error</th>
              </tr>
            </thead>
            <tbody>
              {integrations.map((integration) => (
                <tr key={integration.integration}>
                  <td>{integration.integration}</td>
                  <td>{formatTimestamp(integration.lastSyncedAt)}</td>
                  <td>{integration.healthy ? 'Healthy' : 'Needs attention'}</td>
                  <td>{integration.lastError ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
