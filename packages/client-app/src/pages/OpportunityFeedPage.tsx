import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  listOpportunities,
  type OpportunityStatus,
  type OpportunitySummary,
} from '../opportunities/api';
import { opportunityPath } from '../routes/paths';

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

function formatConfidence(value: number | null): string {
  if (value === null) {
    return '—';
  }
  return `${Math.round(value * 100)}%`;
}

/** Opportunity feed — browse, filter, and open market opportunities. */
export function OpportunityFeedPage() {
  const [opportunities, setOpportunities] = useState<OpportunitySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OpportunityStatus | 'all'>('active');
  const [vertical, setVertical] = useState('');
  const [confidenceMin, setConfidenceMin] = useState('');
  const [confidenceMax, setConfidenceMax] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const pageSize = 20;
  const hasFilters = Boolean(
    vertical.trim() || confidenceMin || confidenceMax || dateFrom || dateTo || status !== 'active'
  );

  const loadOpportunities = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await listOpportunities({
        status,
        vertical: vertical.trim() || undefined,
        confidenceMin: confidenceMin ? Number(confidenceMin) : undefined,
        confidenceMax: confidenceMax ? Number(confidenceMax) : undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        page,
        pageSize,
      });
      setOpportunities(response.opportunities);
      setTotal(response.total);
    } catch {
      setError('Unable to load the opportunity feed.');
    } finally {
      setLoading(false);
    }
  }, [confidenceMax, confidenceMin, dateFrom, dateTo, page, status, vertical]);

  useEffect(() => {
    void loadOpportunities();
  }, [loadOpportunities]);

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    void loadOpportunities();
  }

  function clearFilters() {
    setStatus('active');
    setVertical('');
    setConfidenceMin('');
    setConfidenceMax('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <h1>Opportunity Feed</h1>
          <p className="page-header__subtitle">
            Market opportunities identified from external signals and ecosystem context.
          </p>
        </div>
      </header>

      <form className="filter-bar" onSubmit={handleFilterSubmit}>
        <select value={status} onChange={(event) => setStatus(event.target.value as OpportunityStatus | 'all')}>
          <option value="active">Active</option>
          <option value="in_progress">In progress</option>
          <option value="dismissed">Dismissed</option>
          <option value="all">All statuses</option>
        </select>
        <input
          type="text"
          placeholder="Vertical (BFSI, Healthcare…)"
          value={vertical}
          onChange={(event) => setVertical(event.target.value)}
        />
        <input
          type="number"
          min="0"
          max="1"
          step="0.05"
          placeholder="Min confidence"
          value={confidenceMin}
          onChange={(event) => setConfidenceMin(event.target.value)}
        />
        <input
          type="number"
          min="0"
          max="1"
          step="0.05"
          placeholder="Max confidence"
          value={confidenceMax}
          onChange={(event) => setConfidenceMax(event.target.value)}
        />
        <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
        <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
        <button type="submit" className="button">
          Apply
        </button>
        {hasFilters ? (
          <button type="button" className="button button--ghost" onClick={clearFilters}>
            Clear filters
          </button>
        ) : null}
      </form>

      {loading ? <p>Loading opportunities…</p> : null}
      {error ? <p className="form-error">{error}</p> : null}

      {!loading && !error && opportunities.length === 0 ? (
        <div className="empty-state">
          <h2>No opportunities identified yet</h2>
          <p>
            When the Opportunity Engine detects demand signals, they will appear here with confidence
            scores and supporting evidence.
          </p>
        </div>
      ) : null}

      {!loading && opportunities.length > 0 ? (
        <>
          <p className="results-meta">
            {total} opportunit{total === 1 ? 'y' : 'ies'}
            {hasFilters ? ' matching your filters' : ''}
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Vertical</th>
                  <th>Confidence</th>
                  <th>Signals</th>
                  <th>Generated</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {opportunities.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link to={opportunityPath(item.id)}>
                        {item.title}
                        {item.resurfacedAt ? ' (resurfaced)' : ''}
                      </Link>
                    </td>
                    <td>{item.vertical ?? '—'}</td>
                    <td>{formatConfidence(item.confidence)}</td>
                    <td>{item.signalCount}</td>
                    <td>{formatDate(item.createdAt)}</td>
                    <td>{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <button
              type="button"
              className="button button--ghost"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="button button--ghost"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            >
              Next
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
