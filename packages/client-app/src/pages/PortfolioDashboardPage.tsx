import { Alert, Button, Card, List, Space, Spin, Tag, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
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

const { Text, Paragraph } = Typography;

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

function PortfolioNav() {
  return (
    <nav aria-label="Portfolio views">
      <Space wrap>
        <NavLink to={paths.portfolio}>
          {({ isActive }) => <Button type={isActive ? 'primary' : 'default'}>Dashboard</Button>}
        </NavLink>
        <NavLink to={paths.portfolioResources}>
          {({ isActive }) => <Button type={isActive ? 'primary' : 'default'}>Resource allocation</Button>}
        </NavLink>
        <NavLink to={paths.briefings}>
          {({ isActive }) => <Button type={isActive ? 'primary' : 'default'}>Briefings</Button>}
        </NavLink>
      </Space>
    </nav>
  );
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
    return <Spin tip="Loading portfolio dashboard…" />;
  }

  if (!dashboard) {
    return (
      <PageContainer>
        <PageCard>
          <ErrorAlert message={error ?? 'Portfolio dashboard unavailable.'} />
        </PageCard>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeaderBlock
        title="Portfolio dashboard"
        subtitle={`Last refreshed ${new Date(dashboard.refreshedAt).toLocaleString()}`}
      />
      <PortfolioNav />

      {recommendations.length > 0 ? (
        <PageCard title="Strategic recommendations">
          <List
            dataSource={recommendations}
            renderItem={(recommendation) => (
              <List.Item>
                <Space direction="vertical" align="start" style={{ width: '100%' }}>
                  <Text strong>{recommendation.title}</Text>
                  {recommendation.rationale ? <SubtleText>{recommendation.rationale}</SubtleText> : null}
                  <Paragraph
                    style={{ fontFamily: 'monospace', marginBottom: 0 }}
                    copyable
                  >
                    {JSON.stringify(recommendation.supportingData, null, 2)}
                  </Paragraph>
                  <Space>
                    <Button onClick={() => void handleActOnRecommendation(recommendation.id)}>
                      Act on recommendation
                    </Button>
                    {dismissConfirm === recommendation.id ? (
                      <>
                        <Text>Dismiss this recommendation?</Text>
                        <Button onClick={() => void handleDismissRecommendation(recommendation.id)}>
                          Confirm dismiss
                        </Button>
                        <Button onClick={() => setDismissConfirm(null)}>Cancel</Button>
                      </>
                    ) : (
                      <Button onClick={() => setDismissConfirm(recommendation.id)}>Dismiss</Button>
                    )}
                  </Space>
                </Space>
              </List.Item>
            )}
          />
        </PageCard>
      ) : null}

      {error ? <ErrorAlert message={error} /> : null}

      {dashboard.events.length === 0 ? (
        <PageCard>
          <Typography.Title level={4}>No active events</Typography.Title>
          <SubtleText>Activate an event draft to see it on the portfolio dashboard.</SubtleText>
        </PageCard>
      ) : (
        <List
          grid={{ gutter: 16, xs: 1, sm: 1, md: 1, lg: 1, xl: 1, xxl: 1 }}
          dataSource={dashboard.events}
          renderItem={(event) => (
            <List.Item>
              <Card>
                <Space direction="vertical" align="start">
                  <Link to={eventWorkspacePath(event.eventId)}>
                    <Text strong>{event.title}</Text>
                  </Link>
                  <SubtleText>{formatDate(event.eventDate)}</SubtleText>
                  <Text>
                    Tasks {event.taskCompletionPercent}% ({event.tasksCompleted}/{event.tasksTotal})
                  </Text>
                  <Text>
                    Pipeline {formatAmount(event.weightedForecast)}
                    {event.revenueTarget !== null ? (
                      <>
                        {' '}
                        / target {formatAmount(event.revenueTarget)}
                        {event.pipelinePercent !== null ? ` (${event.pipelinePercent}%)` : null}
                      </>
                    ) : null}
                  </Text>
                  {event.activeRiskFlags > 0 ? (
                    <Alert
                      type="error"
                      message={`${event.activeRiskFlags} active risk flag${event.activeRiskFlags === 1 ? '' : 's'}${event.highestRiskSeverity ? ` · ${event.highestRiskSeverity} severity` : ''}`}
                      showIcon
                    />
                  ) : (
                    <SubtleText>No active risk flags</SubtleText>
                  )}
                  {event.atRiskRevenue ? (
                    <Tag color="error">Revenue forecast below target threshold</Tag>
                  ) : null}
                </Space>
              </Card>
            </List.Item>
          )}
        />
      )}
    </PageContainer>
  );
}
