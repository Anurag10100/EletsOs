import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listEventDrafts, type EventDraftSummary } from '../events/api';
import { eventBriefPath, eventDraftPath, paths } from '../routes/paths';

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

/** List of event drafts with status and navigation to the editor. */
export function EventDraftListPage() {
  const [drafts, setDrafts] = useState<EventDraftSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listEventDrafts()
      .then(setDrafts)
      .catch(() => setError('Unable to load event drafts.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <h1>Event Drafts</h1>
          <p className="page-header__subtitle">
            AI-generated event plans awaiting review and activation.
          </p>
        </div>
        <Link to={eventBriefPath()} className="button button--primary">
          New event brief
        </Link>
      </header>

      {loading ? <p>Loading drafts…</p> : null}
      {error ? <p className="form-error">{error}</p> : null}

      {!loading && drafts.length === 0 ? (
        <div className="empty-state">
          <h2>No event drafts yet</h2>
          <p>Submit an Event Brief to generate your first structured plan.</p>
          <Link to={eventBriefPath()} className="button button--primary">
            Create event brief
          </Link>
        </div>
      ) : null}

      {!loading && drafts.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Vertical</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {drafts.map((draft) => (
                <tr key={draft.id}>
                  <td>
                    <Link to={eventDraftPath(draft.id)}>{draft.title}</Link>
                  </td>
                  <td>{draft.vertical}</td>
                  <td>{draft.status}</td>
                  <td>{formatDate(draft.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="page-header__subtitle">
        <Link to={paths.opportunities}>Back to opportunities</Link>
      </p>
    </section>
  );
}
