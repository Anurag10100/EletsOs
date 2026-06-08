import {
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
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

const { Text, Paragraph } = Typography;

function formatTimestamp(value: string | null): string {
  if (!value) {
    return 'Never';
  }
  return new Date(value).toLocaleString();
}

function IntegrationStatusLine({
  connected,
  sync,
}: {
  connected: boolean;
  sync: { lastSyncedAt: string | null; healthy: boolean } | null;
}) {
  return (
    <Paragraph>
      Status: {connected ? 'Connected' : 'Not connected'}
      {sync ? (
        <>
          {' '}
          · Last synced {formatTimestamp(sync.lastSyncedAt)} · {sync.healthy ? 'Healthy' : 'Needs attention'}
        </>
      ) : null}
    </Paragraph>
  );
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
      <PageContainer>
        <PageCard>
          <PageHeaderBlock title="Integrations" />
          <p>Admin access is required to view integration sync status.</p>
        </PageCard>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title="Integrations"
          subtitle="Connect HubSpot, Gmail, Zoho Forms, WhatsApp Business, and LinkedIn, and monitor sync health for connected data sources."
        />

        <Space direction="vertical" size="middle" style={{ width: '100%', marginTop: 24 }}>
          <Card title="HubSpot" size="small">
            {hubspot ? (
              <>
                <IntegrationStatusLine connected={hubspot.connection.connected} sync={hubspot.sync} />
                {hubspot.connection.connected ? (
                  <Button loading={disconnectingHubspot} onClick={() => void handleDisconnectHubspot()}>
                    {disconnectingHubspot ? 'Disconnecting…' : 'Disconnect HubSpot'}
                  </Button>
                ) : (
                  <Button onClick={() => void handleConnectHubspot()}>Connect HubSpot</Button>
                )}
              </>
            ) : null}
          </Card>

          <Card title="Gmail" size="small">
            {gmail ? (
              <>
                <IntegrationStatusLine connected={gmail.connection.connected} sync={gmail.sync} />
                {gmail.sync?.lastError ? <ErrorAlert message={gmail.sync.lastError} /> : null}
                {gmail.connection.connected ? (
                  <Button loading={disconnectingGmail} onClick={() => void handleDisconnectGmail()}>
                    {disconnectingGmail ? 'Disconnecting…' : 'Disconnect Gmail'}
                  </Button>
                ) : (
                  <Button onClick={() => void handleConnectGmail()}>Connect Gmail</Button>
                )}
              </>
            ) : null}
          </Card>

          <Card title="Zoho Forms" size="small">
            {zoho ? (
              <>
                <IntegrationStatusLine connected={zoho.connection.connected} sync={zoho.sync} />
                {zoho.sync?.lastError ? <ErrorAlert message={zoho.sync.lastError} /> : null}
                {zoho.connection.connected ? (
                  <Button loading={disconnectingZoho} onClick={() => void handleDisconnectZoho()}>
                    {disconnectingZoho ? 'Disconnecting…' : 'Disconnect Zoho Forms'}
                  </Button>
                ) : (
                  <Button onClick={() => void handleConnectZoho()}>Connect Zoho Forms</Button>
                )}

                {zoho.connection.connected ? (
                  <div style={{ marginTop: 16 }}>
                    <Typography.Title level={5}>Form sync configuration</Typography.Title>
                    <Form layout="vertical">
                      <Form.Item label="Form to sync">
                        <Select
                          value={selectedFormId || undefined}
                          placeholder="Select a form…"
                          onChange={(value) => setSelectedFormId(value ?? '')}
                          allowClear
                          options={availableZohoForms.map((form) => ({
                            value: form.formId,
                            label: form.formName,
                          }))}
                        />
                      </Form.Item>
                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item label="Contact name field">
                            <Input
                              value={fieldMapping.contactName ?? ''}
                              onChange={(event) =>
                                setFieldMapping((current) => ({
                                  ...current,
                                  contactName: event.target.value,
                                }))
                              }
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item label="Email field">
                            <Input
                              value={fieldMapping.email ?? ''}
                              onChange={(event) =>
                                setFieldMapping((current) => ({ ...current, email: event.target.value }))
                              }
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item label="Organization field">
                            <Input
                              value={fieldMapping.organizationName ?? ''}
                              onChange={(event) =>
                                setFieldMapping((current) => ({
                                  ...current,
                                  organizationName: event.target.value,
                                }))
                              }
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item label="Event association field">
                            <Input
                              value={fieldMapping.eventAssociation ?? ''}
                              onChange={(event) =>
                                setFieldMapping((current) => ({
                                  ...current,
                                  eventAssociation: event.target.value,
                                }))
                              }
                            />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Button
                        disabled={savingZohoForm || !selectedFormId}
                        onClick={() => void handleSaveZohoForm()}
                      >
                        {savingZohoForm ? 'Saving…' : 'Save form sync'}
                      </Button>

                      {zoho.forms.length > 0 ? (
                        <Table
                          style={{ marginTop: 16 }}
                          rowKey="formId"
                          dataSource={zoho.forms}
                          pagination={false}
                          columns={[
                            { title: 'Form', dataIndex: 'formName' },
                            {
                              title: 'Poll interval',
                              render: (_, form) => `${Math.round(form.pollIntervalSeconds / 60)} min`,
                            },
                            {
                              title: 'Last synced',
                              render: (_, form) => formatTimestamp(form.lastSyncedAt),
                            },
                            {
                              title: '',
                              render: (_, form) => (
                                <Button type="link" onClick={() => void handleRemoveZohoForm(form.formId)}>
                                  Remove
                                </Button>
                              ),
                            },
                          ]}
                        />
                      ) : null}
                    </Form>
                  </div>
                ) : null}
              </>
            ) : null}
          </Card>

          <Card title="WhatsApp Business" size="small">
            {whatsapp ? (
              <>
                <IntegrationStatusLine connected={whatsapp.connection.connected} sync={whatsapp.sync} />
                {whatsapp.sync?.lastError ? <ErrorAlert message={whatsapp.sync.lastError} /> : null}

                <Card title="API access limitations" size="small" style={{ marginTop: 16 }}>
                  <ul>
                    {whatsapp.webhook.limitations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </Card>

                <div style={{ marginTop: 16 }}>
                  <Paragraph>
                    Webhook URL: <Text code>{whatsapp.webhook.webhookUrl}</Text>
                  </Paragraph>
                  <Paragraph>
                    Verify token configured:{' '}
                    {whatsapp.webhook.verifyTokenConfigured
                      ? 'Yes'
                      : 'No — set WHATSAPP_WEBHOOK_VERIFY_TOKEN'}
                  </Paragraph>
                </div>

                {whatsapp.connection.connected ? (
                  <div style={{ marginTop: 16 }}>
                    <Paragraph>
                      Phone number ID: {whatsapp.connection.phoneNumberId}
                      {whatsapp.connection.displayPhoneNumber
                        ? ` · ${whatsapp.connection.displayPhoneNumber}`
                        : null}
                    </Paragraph>
                    <Button loading={disconnectingWhatsapp} onClick={() => void handleDisconnectWhatsapp()}>
                      {disconnectingWhatsapp ? 'Disconnecting…' : 'Disconnect WhatsApp'}
                    </Button>
                  </div>
                ) : (
                  <Form layout="vertical" style={{ marginTop: 16, maxWidth: 480 }}>
                    <Form.Item label="Permanent access token">
                      <Input.Password
                        value={whatsappAccessToken}
                        onChange={(event) => setWhatsappAccessToken(event.target.value)}
                      />
                    </Form.Item>
                    <Form.Item label="Phone number ID">
                      <Input
                        value={whatsappPhoneNumberId}
                        onChange={(event) => setWhatsappPhoneNumberId(event.target.value)}
                      />
                    </Form.Item>
                    <Form.Item label="Business account ID (optional)">
                      <Input
                        value={whatsappBusinessAccountId}
                        onChange={(event) => setWhatsappBusinessAccountId(event.target.value)}
                      />
                    </Form.Item>
                    <Button loading={connectingWhatsapp} onClick={() => void handleConnectWhatsapp()}>
                      {connectingWhatsapp ? 'Connecting…' : 'Connect WhatsApp Business'}
                    </Button>
                  </Form>
                )}
              </>
            ) : null}
          </Card>

          <Card title="LinkedIn" size="small">
            {linkedin ? (
              <>
                <IntegrationStatusLine connected={linkedin.connection.connected} sync={linkedin.sync} />
                <Paragraph>
                  Rate limit health:{' '}
                  {linkedin.rateLimit.healthy ? 'Within quota' : 'Throttled recently'} (
                  {linkedin.rateLimit.recentThrottleCount} throttle events in the last hour)
                </Paragraph>
                {linkedin.sync?.lastError ? <ErrorAlert message={linkedin.sync.lastError} /> : null}
                {linkedin.connection.connected ? (
                  <Button loading={disconnectingLinkedIn} onClick={() => void handleDisconnectLinkedIn()}>
                    {disconnectingLinkedIn ? 'Disconnecting…' : 'Disconnect LinkedIn'}
                  </Button>
                ) : (
                  <Button onClick={() => void handleConnectLinkedIn()}>Connect LinkedIn</Button>
                )}
                <SubtleText style={{ display: 'block', marginTop: 12 }}>
                  Read-only integration — profiles and organization activity signals feed the Ecosystem
                  Graph and Opportunity Engine. No writes are made to LinkedIn.
                </SubtleText>
              </>
            ) : null}
          </Card>
        </Space>

        {loading ? <Spin tip="Loading sync status…" style={{ marginTop: 16 }} /> : null}
        {error ? <ErrorAlert message={error} /> : null}

        {!loading && !error && integrations.length === 0 ? (
          <SubtleText>No integration sync activity recorded yet.</SubtleText>
        ) : null}

        {!loading && integrations.length > 0 ? (
          <Table
            style={{ marginTop: 16 }}
            rowKey="integration"
            dataSource={integrations}
            pagination={false}
            columns={[
              { title: 'Integration', dataIndex: 'integration' },
              {
                title: 'Last synced',
                render: (_, integration) => formatTimestamp(integration.lastSyncedAt),
              },
              {
                title: 'Status',
                render: (_, integration) => (integration.healthy ? 'Healthy' : 'Needs attention'),
              },
              {
                title: 'Last error',
                render: (_, integration) => integration.lastError ?? '—',
              },
            ]}
          />
        ) : null}
      </PageCard>
    </PageContainer>
  );
}
