import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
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
      <section className="page-card">
        <h1>Signal Sources</h1>
        <p>Admin access is required to configure opportunity signal sources.</p>
      </section>
    );
  }

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <h1>Signal Sources</h1>
          <p className="page-header__subtitle">
            Enable or disable external sources monitored by the Opportunity Engine.
          </p>
        </div>
      </header>

      {loading ? <p>Loading signal sources…</p> : null}
      {error ? <p className="form-error">{error}</p> : null}

      {!loading && sources.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>Enabled</th>
                <th>Health</th>
                <th>Last fetched</th>
                <th>Last error</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((source) => (
                <tr key={source.id}>
                  <td>{source.displayName}</td>
                  <td>
                    <button
                      type="button"
                      className="button button--ghost"
                      disabled={savingId === source.id}
                      onClick={() => void toggleSource(source)}
                    >
                      {source.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </td>
                  <td>{source.healthy ? 'Healthy' : 'Needs attention'}</td>
                  <td>{formatTimestamp(source.lastFetchedAt)}</td>
                  <td>{source.lastError ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
