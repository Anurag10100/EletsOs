import { Button, Spin, Table } from 'antd';
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
} from '../components/pageLayout';
import {
  listSignalSources,
  updateSignalSource,
  type SignalSourceRecord,
} from '../opportunities/api';

function formatTimestamp(value: string | null): string {
  if (!value) {
    return 'Never';
  }
  return new Date(value).toLocaleString();
}

/** Admin signal source configuration for the Opportunity Engine. */
export function SignalSourcesSettingsPage() {
  const { user } = useAuth();
  const [sources, setSources] = useState<SignalSourceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role !== 'admin') {
      setLoading(false);
      return;
    }

    void listSignalSources()
      .then(setSources)
      .catch(() => setError('Failed to load signal sources.'))
      .finally(() => setLoading(false));
  }, [user?.role]);

  async function toggleSource(source: SignalSourceRecord) {
    setSavingId(source.id);
    setError(null);
    try {
      const updated = await updateSignalSource(source.id, !source.enabled);
      setSources((current) => current.map((row) => (row.id === updated.id ? updated : row)));
    } catch {
      setError(`Unable to update ${source.displayName}.`);
    } finally {
      setSavingId(null);
    }
  }

  if (user?.role !== 'admin') {
    return (
      <PageContainer>
        <PageCard>
          <PageHeaderBlock title="Signal Sources" />
          <p>Admin access is required to configure opportunity signal sources.</p>
        </PageCard>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title="Signal Sources"
          subtitle="Enable or disable external sources monitored by the Opportunity Engine."
        />

        {loading ? <Spin tip="Loading signal sources…" style={{ marginTop: 16 }} /> : null}
        {error ? <ErrorAlert message={error} /> : null}

        {!loading && sources.length > 0 ? (
          <Table
            style={{ marginTop: 16 }}
            rowKey="id"
            dataSource={sources}
            pagination={false}
            columns={[
              { title: 'Source', dataIndex: 'displayName' },
              {
                title: 'Enabled',
                render: (_, source) => (
                  <Button
                    type="link"
                    disabled={savingId === source.id}
                    onClick={() => void toggleSource(source)}
                  >
                    {source.enabled ? 'Enabled' : 'Disabled'}
                  </Button>
                ),
              },
              {
                title: 'Health',
                render: (_, source) => (source.healthy ? 'Healthy' : 'Needs attention'),
              },
              {
                title: 'Last fetched',
                render: (_, source) => formatTimestamp(source.lastFetchedAt),
              },
              {
                title: 'Last error',
                render: (_, source) => source.lastError ?? '—',
              },
            ]}
          />
        ) : null}
      </PageCard>
    </PageContainer>
  );
}
