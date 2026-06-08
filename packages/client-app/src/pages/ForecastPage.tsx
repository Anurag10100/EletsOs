import { Alert, Card, Spin, Table, Tag, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
import { getRevenueForecast, type RevenueForecastView } from '../revenue/api';
import { useForecastLiveRefresh } from '../revenue/useForecastLiveRefresh';

const { Text, Title } = Typography;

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
    return <Spin tip="Loading revenue forecast…" />;
  }

  if (!forecast) {
    return (
      <PageContainer>
        <PageCard>
          <ErrorAlert message={error ?? 'Forecast unavailable.'} />
        </PageCard>
      </PageContainer>
    );
  }

  const thresholdPercent = Math.round(forecast.riskThresholdRatio * 100);

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title="Revenue Forecast"
          subtitle="Weighted pipeline projections with best- and worst-case scenarios"
        />

        {error ? <ErrorAlert message={error} /> : null}

        {forecast.riskAlerts.length > 0 ? (
          <Alert
            type="error"
            showIcon
            style={{ marginTop: 24 }}
            description={
              <>
                <Title level={2} style={{ marginTop: 0 }}>
                  Revenue risk alerts
                </Title>
                <ul style={{ marginBottom: 0, paddingLeft: 20 }}>
                  {forecast.riskAlerts.map((alert) => (
                    <li key={alert.eventId}>
                      <Text strong>{alert.eventTitle}</Text> — {alert.message} Gap{' '}
                      {formatAmount(alert.gapToTarget)} (forecast {formatAmount(alert.weightedAmount)} vs
                      target {formatAmount(alert.revenueTarget)}).
                    </li>
                  ))}
                </ul>
              </>
            }
          />
        ) : null}

        <Card title="Portfolio" size="small" style={{ marginTop: 16 }}>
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
                <Text type="danger"> · Below {thresholdPercent}% threshold</Text>
              ) : null}
            </p>
          ) : (
            <SubtleText>No portfolio revenue target configured.</SubtleText>
          )}
        </Card>

        <Card title="By event" size="small" style={{ marginTop: 16 }}>
          {forecast.events.length === 0 ? (
            <SubtleText>No active events with forecast data.</SubtleText>
          ) : (
            <Table
              rowKey="eventId"
              dataSource={forecast.events}
              pagination={false}
              columns={[
                {
                  title: 'Event',
                  render: (_, event) => (
                    <>
                      <Text strong>{event.eventTitle}</Text>
                      {event.atRisk ? (
                        <div>
                          <Tag color="error">Below {thresholdPercent}% of target</Tag>
                        </div>
                      ) : null}
                    </>
                  ),
                },
                {
                  title: 'Weighted',
                  render: (_, event) => formatAmount(event.weightedAmount),
                },
                {
                  title: 'Best case',
                  render: (_, event) => formatAmount(event.bestCaseAmount),
                },
                {
                  title: 'Worst case',
                  render: (_, event) => formatAmount(event.worstCaseAmount),
                },
                {
                  title: 'Target',
                  render: (_, event) => formatAmount(event.revenueTarget),
                },
                {
                  title: 'Gap',
                  render: (_, event) =>
                    `${formatAmount(event.gapToTarget)}${
                      event.gapPercent !== null ? ` (${event.gapPercent}%)` : ''
                    }`,
                },
              ]}
            />
          )}
        </Card>
      </PageCard>
    </PageContainer>
  );
}
