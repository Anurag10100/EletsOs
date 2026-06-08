import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { submitEventBrief } from '../events/api';
import { getOpportunity } from '../opportunities/api';
import { eventDraftPath, paths } from '../routes/paths';

/** Event Brief submission form with optional opportunity pre-fill. */
export function EventBriefPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const opportunityId = searchParams.get('opportunityId') ?? undefined;

  const [title, setTitle] = useState('');
  const [vertical, setVertical] = useState('');
  const [geographicFocus, setGeographicFocus] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [context, setContext] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(Boolean(opportunityId));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!opportunityId) {
      return;
    }
    void getOpportunity(opportunityId)
      .then((opportunity) => {
        setTitle(opportunity.title);
        setVertical(opportunity.vertical ?? '');
        setContext({
          summary: opportunity.summary,
          recommendedAction: opportunity.recommendedAction,
          signals: opportunity.signals,
        });
      })
      .catch(() => setError('Unable to pre-fill from the selected opportunity.'))
      .finally(() => setLoading(false));
  }, [opportunityId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !vertical.trim() || submitting) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await submitEventBrief({
        title: title.trim(),
        vertical: vertical.trim(),
        geographicFocus: geographicFocus.trim() || undefined,
        targetDate: targetDate || undefined,
        opportunityId,
        context,
      });
      navigate(eventDraftPath(result.draft.id));
    } catch {
      setError('Unable to submit the event brief.');
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p>Loading opportunity context…</p>;
  }

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <p className="page-header__subtitle">
            <Link to={paths.eventDrafts}>Event drafts</Link>
          </p>
          <h1>Event Brief</h1>
          <p className="page-header__subtitle">
            Provide the minimum details to generate a five-section event plan.
          </p>
        </div>
      </header>

      <form className="knowledge-query-form" onSubmit={(event) => void handleSubmit(event)}>
        <label htmlFor="brief-title">Event title</label>
        <input
          id="brief-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
        />

        <label htmlFor="brief-vertical">Target vertical</label>
        <input
          id="brief-vertical"
          value={vertical}
          onChange={(event) => setVertical(event.target.value)}
          required
        />

        <label htmlFor="brief-geo">Geographic focus (optional)</label>
        <input
          id="brief-geo"
          value={geographicFocus}
          onChange={(event) => setGeographicFocus(event.target.value)}
        />

        <label htmlFor="brief-date">Target date (optional)</label>
        <input
          id="brief-date"
          type="date"
          value={targetDate}
          onChange={(event) => setTargetDate(event.target.value)}
        />

        {opportunityId ? (
          <p className="page-header__subtitle">Pre-filled from opportunity {opportunityId}</p>
        ) : null}

        <button type="submit" className="button button--primary" disabled={submitting}>
          {submitting ? 'Generating draft…' : 'Generate event draft'}
        </button>
      </form>

      {error ? <p className="form-error">{error}</p> : null}
    </section>
  );
}
