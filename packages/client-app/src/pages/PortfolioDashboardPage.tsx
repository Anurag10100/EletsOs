import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import {
  actOnRecommendation,
  dismissRecommendation,
  getPortfolioDashboard,
  listRecommendations,
  type PortfolioDashboardView,
  type RecommendationRecord,
} from '../portfolio/api';
import { useBriefingLiveRefresh } from '../portfolio/useBriefingLiveRefresh';
import { usePortfolioLiveRefresh } from '../portfolio/usePortfolioLiveRefresh';
import { eventDraftPath, eventWorkspacePath, paths } from '../routes/paths';

function formatAmount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '—';
  }
  return `₹${value.toLocaleString('en-IN')}`;
}

function formatDate(value: string | null): string {
  if (!value) {
    return 'Date TBC';
  }
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

/** Portfolio dashboard — active events with pipeline, tasks, and risk indicators. */
export function PortfolioDashboardPage() {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState<PortfolioDashboardView | null>(null);
  const [recommendations, setRecommendations] = useState<RecommendationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dismissConfirm, setDismissConfirm] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const [response, recs] = await Promise.all([
        getPortfolioDashboard(),
        listRecommendations(),
      ]);
      setDashboard(response);
      setRecommendations(recs);
    } catch {
      setError('Unable to load portfolio dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  usePortfolioLiveRefresh(() => {
    void loadDashboard();
  });

  useBriefingLiveRefresh(() => {
    void loadDashboard();
  });

  async function handleDismissRecommendation(id: string) {
    await dismissRecommendation(id);
    setDismissConfirm(null);
    await loadDashboard();
  }

  async function handleActOnRecommendation(id: string) {
    const outcome = await actOnRecommendation(id);
    navigate(eventDraftPath(outcome.eventDraftId));
  }

  if (loading) {
    return <p>Loading portfolio dashboard…</p>;
  }

  if (!dashboard) {
    return (
      <section className="page-card">
        <p className="form-error">{error ?? 'Portfolio dashboard unavailable.'}</p>
      </section>
    );
  }

  return (
    <section>
      <header className="page-header">
        <h1>Portfolio dashboard</h1>
        <p className="page-header__subtitle">
          Last refreshed {new Date(dashboard.refreshedAt).toLocaleString()}
        </p>
        <nav className="app-nav" aria-label="Portfolio views">
          <NavLink to={paths.portfolio} className="app-nav__link" end>
            Dashboard
          </NavLink>
          <NavLink to={paths.portfolioResources} className="app-nav__link">
            Resource allocation
          </NavLink>
          <NavLink to={paths.briefings} className="app-nav__link">
            Briefings
          </NavLink>
        </nav>
      </header>

      {recommendations.length > 0 ? (
        <section className="page-card">
          <h2>Strategic recommendations</h2>
          <ul className="directory-list">
            {recommendations.map((recommendation) => (
              <li key={recommendation.id} className="directory-list__item">
                <strong>{recommendation.title}</strong>
                {recommendation.rationale ? (
                  <p className="page-header__subtitle">{recommendation.rationale}</p>
                ) : null}
                <pre>{JSON.stringify(recommendation.supportingData, null, 2)}</pre>
                <button type="button" onClick={() => void handleActOnRecommendation(recommendation.id)}>
                  Act on recommendation
                </button>
                {dismissConfirm === recommendation.id ? (
                  <>
                    <p>Dismiss this recommendation?</p>
                    <button
                      type="button"
                      onClick={() => void handleDismissRecommendation(recommendation.id)}
                    >
                      Confirm dismiss
                    </button>
                    <button type="button" onClick={() => setDismissConfirm(null)}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setDismissConfirm(recommendation.id)}>
                    Dismiss
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {error ? <p className="form-error">{error}</p> : null}

      {dashboard.events.length === 0 ? (
        <section className="page-card">
          <h2>No active events</h2>
          <p className="page-header__subtitle">
            Activate an event draft to see it on the portfolio dashboard.
          </p>
        </section>
      ) : (
        <ul className="directory-list">
          {dashboard.events.map((event) => (
            <li key={event.eventId} className="directory-list__item page-card">
              <div>
                <Link to={eventWorkspacePath(event.eventId)}>
                  <strong>{event.title}</strong>
                </Link>
                <p className="page-header__subtitle">{formatDate(event.eventDate)}</p>
              </div>
              <p>
                Tasks {event.taskCompletionPercent}% ({event.tasksCompleted}/{event.tasksTotal})
              </p>
              <p>
                Pipeline {formatAmount(event.weightedForecast)}
                {event.revenueTarget !== null ? (
                  <>
                    {' '}
                    / target {formatAmount(event.revenueTarget)}
                    {event.pipelinePercent !== null ? ` (${event.pipelinePercent}%)` : null}
                  </>
                ) : null}
              </p>
              {event.activeRiskFlags > 0 ? (
                <p className="form-error">
                  {event.activeRiskFlags} active risk flag
                  {event.activeRiskFlags === 1 ? '' : 's'}
                  {event.highestRiskSeverity ? ` · ${event.highestRiskSeverity} severity` : ''}
                </p>
              ) : (
                <p className="page-header__subtitle">No active risk flags</p>
              )}
              {event.atRiskRevenue ? (
                <p className="form-error">Revenue forecast below target threshold</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
