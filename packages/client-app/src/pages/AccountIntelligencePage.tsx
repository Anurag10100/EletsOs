import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getAccountIntelligence, type AccountIntelligenceView } from '../accounts/api';
import { entityProfilePath } from '../graph/types';
import { memoryItemPath, paths } from '../routes/paths';

function formatAmount(value: string | null): string {
  if (!value) {
    return '—';
  }
  return `₹${Number(value).toLocaleString('en-IN')}`;
}

function formatLikelihood(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** Consolidated sponsor account intelligence view. */
export function AccountIntelligencePage() {
  const { orgId } = useParams();
  const [intelligence, setIntelligence] = useState<AccountIntelligenceView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orgId) {
      return;
    }
    void getAccountIntelligence(orgId)
      .then(setIntelligence)
      .catch(() => setError('Unable to load account intelligence.'))
      .finally(() => setLoading(false));
  }, [orgId]);

  if (loading) {
    return <p>Loading account intelligence…</p>;
  }

  if (!intelligence) {
    return (
      <section className="page-card">
        <p className="form-error">{error ?? 'Organization not found.'}</p>
        <Link to={paths.directory}>Back to directory</Link>
      </section>
    );
  }

  const score = intelligence.sponsorScore;

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <p className="page-header__subtitle">
            <Link to={paths.directory}>Directory</Link> ·{' '}
            <Link to={entityProfilePath('organization', intelligence.organizationId)}>
              Organization profile
            </Link>
          </p>
          <h1>{intelligence.name}</h1>
          <p className="page-header__subtitle">
            {intelligence.sector ?? 'Sector unknown'}
            {intelligence.website ? ` · ${intelligence.website}` : ''}
          </p>
        </div>
      </header>

      {error ? <p className="form-error">{error}</p> : null}

      <section className="knowledge-exchange">
        <h2>Sponsor Score</h2>
        {score ? (
          <>
            <p>
              <strong>{formatLikelihood(score.likelihood)}</strong> likelihood · Budget{' '}
              {score.budgetMin || score.budgetMax
                ? `${formatAmount(score.budgetMin ? String(score.budgetMin) : null)} – ${formatAmount(score.budgetMax ? String(score.budgetMax) : null)}`
                : 'not estimated'}
            </p>
            <p>{score.timing}</p>
            {score.confidence === 'low' ? (
              <p className="form-error">Low-confidence score — limited sponsor signals available.</p>
            ) : null}
            {score.updatedAt ? (
              <p className="page-header__subtitle">
                Last updated {new Date(score.updatedAt).toLocaleString()}
              </p>
            ) : null}
            <ul>
              {score.signals.map((signal) => (
                <li key={signal}>{signal}</li>
              ))}
            </ul>
          </>
        ) : (
          <p className="page-header__subtitle">No sponsor score yet — nightly scoring will populate this.</p>
        )}
      </section>

      <section className="knowledge-exchange">
        <h2>Open pipeline</h2>
        {intelligence.openPipelineDeals.length === 0 ? (
          <p className="page-header__subtitle">No open deals for this organization.</p>
        ) : (
          <ul className="directory-list">
            {intelligence.openPipelineDeals.map((deal) => (
              <li key={deal.id} className="directory-list__item">
                <strong>{deal.name}</strong> · {deal.stage} · {formatAmount(deal.amount)} ·{' '}
                {deal.eventTitle ?? 'No event'}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="knowledge-exchange">
        <h2>Historical deals</h2>
        {intelligence.historicalDeals.length === 0 ? (
          <p className="page-header__subtitle">No deal history recorded yet.</p>
        ) : (
          <ul className="directory-list">
            {intelligence.historicalDeals.map((deal) => (
              <li key={deal.id} className="directory-list__item">
                <strong>{deal.name}</strong> · {deal.stage} · {formatAmount(deal.amount)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="knowledge-exchange">
        <h2>Event participation</h2>
        {intelligence.eventParticipation.length === 0 ? (
          <p className="page-header__subtitle">No recorded event participation.</p>
        ) : (
          <ul className="directory-list">
            {intelligence.eventParticipation.map((event) => (
              <li key={`${event.eventId}-${event.role}`} className="directory-list__item">
                <strong>{event.eventName}</strong> · {event.role}
                {event.viaPersonName ? ` via ${event.viaPersonName}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="knowledge-exchange">
        <h2>Warm introductions</h2>
        {intelligence.warmIntroductions.length === 0 ? (
          <p className="page-header__subtitle">No warm introduction paths found in the graph.</p>
        ) : (
          <ul className="directory-list">
            {intelligence.warmIntroductions.map((intro) => (
              <li key={`${intro.contactId}-${intro.prospectName}`} className="directory-list__item">
                <Link to={entityProfilePath('person', intro.contactId)}>{intro.contactName}</Link> —{' '}
                {intro.connectionSummary}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="knowledge-exchange">
        <h2>Memory items</h2>
        {intelligence.memoryItems.length === 0 ? (
          <p className="page-header__subtitle">No linked memory items.</p>
        ) : (
          <ul className="directory-list">
            {intelligence.memoryItems.map((item) => (
              <li key={item.memoryItemId} className="directory-list__item">
                <Link to={memoryItemPath(item.memoryItemId)}>{item.title}</Link> · {item.contentType}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
