import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  actOnOpportunity,
  dismissOpportunity,
  getOpportunity,
  type OpportunityDetail,
} from '../opportunities/api';
import { eventDraftPath, paths } from '../routes/paths';

function formatDate(value: string): string {
  return new Date(value).toLocaleString();
}

/** Opportunity detail — signals, recommended action, act-on and dismiss flows. */
export function OpportunityDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [opportunity, setOpportunity] = useState<OpportunityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dismissReason, setDismissReason] = useState('');
  const [showDismissForm, setShowDismissForm] = useState(false);
  const [actionPending, setActionPending] = useState(false);

  useEffect(() => {
    if (!id) {
      return;
    }
    void getOpportunity(id)
      .then(setOpportunity)
      .catch(() => setError('Unable to load this opportunity.'))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleActOn() {
    if (!id || actionPending) {
      return;
    }
    setActionPending(true);
    setError(null);
    try {
      const result = await actOnOpportunity(id);
      setOpportunity(result.opportunity);
      navigate(eventDraftPath(result.eventDraftId));
    } catch {
      setError('Unable to start event creation from this opportunity.');
    } finally {
      setActionPending(false);
    }
  }

  async function handleDismiss(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!id || actionPending) {
      return;
    }
    setActionPending(true);
    setError(null);
    try {
      const result = await dismissOpportunity(id, dismissReason.trim() || undefined);
      setOpportunity(result.opportunity);
      setShowDismissForm(false);
      navigate(paths.opportunities);
    } catch {
      setError('Unable to dismiss this opportunity.');
    } finally {
      setActionPending(false);
    }
  }

  if (loading) {
    return <p>Loading opportunity…</p>;
  }

  if (!opportunity) {
    return (
      <section className="page-card">
        <p className="form-error">{error ?? 'Opportunity not found.'}</p>
        <Link to={paths.opportunities}>Back to feed</Link>
      </section>
    );
  }

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <p className="page-header__subtitle">
            <Link to={paths.opportunities}>Opportunity Feed</Link>
          </p>
          <h1>{opportunity.title}</h1>
          <p className="page-header__subtitle">
            {opportunity.vertical ?? 'General'} ·{' '}
            {opportunity.confidence !== null
              ? `${Math.round(opportunity.confidence * 100)}% confidence`
              : 'Confidence pending'}
            {opportunity.resurfacedAt ? ' · Resurfaced with new evidence' : ''}
          </p>
        </div>
        {opportunity.status === 'active' ? (
          <div className="page-header__actions">
            <button
              type="button"
              className="button button--primary"
              disabled={actionPending}
              onClick={() => void handleActOn()}
            >
              Create Event
            </button>
            <button
              type="button"
              className="button button--ghost"
              disabled={actionPending}
              onClick={() => setShowDismissForm((value) => !value)}
            >
              Dismiss
            </button>
          </div>
        ) : null}
      </header>

      {error ? <p className="form-error">{error}</p> : null}

      {opportunity.summary ? (
        <section className="entity-profile__section">
          <h2>Summary</h2>
          <p>{opportunity.summary}</p>
        </section>
      ) : null}

      {opportunity.recommendedAction ? (
        <section className="entity-profile__section">
          <h2>Recommended action</h2>
          <p>{opportunity.recommendedAction}</p>
        </section>
      ) : null}

      <section className="entity-profile__section">
        <h2>Supporting signals</h2>
        {opportunity.signals.length === 0 ? (
          <p>No linked signals yet.</p>
        ) : (
          <ul className="directory-results__list">
            {opportunity.signals.map((signal) => (
              <li key={signal.id} className="directory-results__item">
                <strong>{signal.title}</strong>
                <span>{signal.source}</span>
                <p>{signal.body ?? 'No excerpt available.'}</p>
                <p className="page-header__subtitle">Observed {formatDate(signal.observedAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {showDismissForm ? (
        <form className="knowledge-query-form" onSubmit={(event) => void handleDismiss(event)}>
          <label htmlFor="dismiss-reason">Dismiss reason (optional)</label>
          <textarea
            id="dismiss-reason"
            rows={2}
            value={dismissReason}
            onChange={(event) => setDismissReason(event.target.value)}
            placeholder="Not aligned with current portfolio…"
          />
          <button type="submit" className="button" disabled={actionPending}>
            Confirm dismiss
          </button>
        </form>
      ) : null}
    </section>
  );
}
