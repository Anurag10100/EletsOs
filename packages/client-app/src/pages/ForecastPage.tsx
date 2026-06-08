import { useCallback, useEffect, useState } from 'react';
import { getRevenueForecast, type RevenueForecastView } from '../revenue/api';
import { useForecastLiveRefresh } from '../revenue/useForecastLiveRefresh';

function formatAmount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '—';
  }
  return `₹${value.toLocaleString('en-IN')}`;
}

/** Revenue forecast — weighted/best/worst scenarios with target gap and risk alerts. */
export function ForecastPage() {
  const [forecast, setForecast] = useState<RevenueForecastView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadForecast = useCallback(async () => {
    setError(null);
    try {
      const response = await getRevenueForecast();
      setForecast(response);
    } catch {
      setError('Unable to load revenue forecast.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadForecast();
  }, [loadForecast]);

  useForecastLiveRefresh(() => {
    void loadForecast();
  });

  if (loading) {
    return <p>Loading revenue forecast…</p>;
  }

  if (!forecast) {
    return (
      <section className="page-card">
        <p className="form-error">{error ?? 'Forecast unavailable.'}</p>
      </section>
    );
  }

  const thresholdPercent = Math.round(forecast.riskThresholdRatio * 100);

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <h1>Revenue Forecast</h1>
          <p className="page-header__subtitle">
            Weighted pipeline projections with best- and worst-case scenarios
          </p>
        </div>
      </header>

      {error ? <p className="form-error">{error}</p> : null}

      {forecast.riskAlerts.length > 0 ? (
        <section className="knowledge-exchange directory-error">
          <h2>Revenue risk alerts</h2>
          <ul>
            {forecast.riskAlerts.map((alert) => (
              <li key={alert.eventId}>
                <strong>{alert.eventTitle}</strong> — {alert.message} Gap{' '}
                {formatAmount(alert.gapToTarget)} (forecast {formatAmount(alert.weightedAmount)} vs
                target {formatAmount(alert.revenueTarget)}).
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="knowledge-exchange">
        <h2>Portfolio</h2>
        <p>
          Weighted {formatAmount(forecast.portfolio.weightedAmount)} · Best{' '}
          {formatAmount(forecast.portfolio.bestCaseAmount)} · Worst{' '}
          {formatAmount(forecast.portfolio.worstCaseAmount)}
        </p>
        {forecast.portfolio.revenueTarget !== null ? (
          <p>
            Target {formatAmount(forecast.portfolio.revenueTarget)} · Gap{' '}
            {formatAmount(forecast.portfolio.gapToTarget)}
            {forecast.portfolio.atRisk ? (
              <span className="form-error"> · Below {thresholdPercent}% threshold</span>
            ) : null}
          </p>
        ) : (
          <p className="page-header__subtitle">No portfolio revenue target configured.</p>
        )}
      </section>

      <section className="knowledge-exchange">
        <h2>By event</h2>
        {forecast.events.length === 0 ? (
          <p className="page-header__subtitle">No active events with forecast data.</p>
        ) : (
          <table className="directory-list">
            <thead>
              <tr>
                <th>Event</th>
                <th>Weighted</th>
                <th>Best case</th>
                <th>Worst case</th>
                <th>Target</th>
                <th>Gap</th>
              </tr>
            </thead>
            <tbody>
              {forecast.events.map((event) => (
                <tr key={event.eventId} className="directory-list__item">
                  <td>
                    <strong>{event.eventTitle}</strong>
                    {event.atRisk ? (
                      <p className="form-error">Below {thresholdPercent}% of target</p>
                    ) : null}
                  </td>
                  <td>{formatAmount(event.weightedAmount)}</td>
                  <td>{formatAmount(event.bestCaseAmount)}</td>
                  <td>{formatAmount(event.worstCaseAmount)}</td>
                  <td>{formatAmount(event.revenueTarget)}</td>
                  <td>
                    {formatAmount(event.gapToTarget)}
                    {event.gapPercent !== null ? ` (${event.gapPercent}%)` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}
