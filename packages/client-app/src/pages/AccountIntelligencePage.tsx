import { Alert, Card, List, Spin, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
import { getAccountIntelligence, type AccountIntelligenceView } from '../accounts/api';
import { entityProfilePath } from '../graph/types';
import { memoryItemPath, paths } from '../routes/paths';

const { Text } = Typography;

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
    return <Spin tip="Loading account intelligence…" />;
  }

  if (!intelligence) {
    return (
      <PageContainer>
        <PageCard>
          <ErrorAlert message={error ?? 'Organization not found.'} />
          <Link to={paths.directory}>Back to directory</Link>
        </PageCard>
      </PageContainer>
    );
  }

  const score = intelligence.sponsorScore;

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title={intelligence.name}
          subtitle={
            <>
              <SubtleText>
                <Link to={paths.directory}>Directory</Link> ·{' '}
                <Link to={entityProfilePath('organization', intelligence.organizationId)}>
                  Organization profile
                </Link>
              </SubtleText>
              <br />
              {intelligence.sector ?? 'Sector unknown'}
              {intelligence.website ? ` · ${intelligence.website}` : ''}
            </>
          }
        />

        {error ? <ErrorAlert message={error} /> : null}

        <Card title="Sponsor Score" size="small" style={{ marginTop: 24 }}>
          {score ? (
            <>
              <p>
                <Text strong>{formatLikelihood(score.likelihood)}</Text> likelihood · Budget{' '}
                {score.budgetMin || score.budgetMax
                  ? `${formatAmount(score.budgetMin ? String(score.budgetMin) : null)} – ${formatAmount(score.budgetMax ? String(score.budgetMax) : null)}`
                  : 'not estimated'}
              </p>
              <p>{score.timing}</p>
              {score.confidence === 'low' ? (
                <Alert type="warning" message="Low-confidence score — limited sponsor signals available." showIcon />
              ) : null}
              {score.updatedAt ? (
                <SubtleText>Last updated {new Date(score.updatedAt).toLocaleString()}</SubtleText>
              ) : null}
              <List
                size="small"
                dataSource={score.signals}
                renderItem={(signal) => <List.Item>{signal}</List.Item>}
              />
            </>
          ) : (
            <SubtleText>No sponsor score yet — nightly scoring will populate this.</SubtleText>
          )}
        </Card>

        <Card title="Open pipeline" size="small" style={{ marginTop: 16 }}>
          {intelligence.openPipelineDeals.length === 0 ? (
            <SubtleText>No open deals for this organization.</SubtleText>
          ) : (
            <List
              dataSource={intelligence.openPipelineDeals}
              renderItem={(deal) => (
                <List.Item>
                  <Text strong>{deal.name}</Text> · {deal.stage} · {formatAmount(deal.amount)} ·{' '}
                  {deal.eventTitle ?? 'No event'}
                </List.Item>
              )}
            />
          )}
        </Card>

        <Card title="Historical deals" size="small" style={{ marginTop: 16 }}>
          {intelligence.historicalDeals.length === 0 ? (
            <SubtleText>No deal history recorded yet.</SubtleText>
          ) : (
            <List
              dataSource={intelligence.historicalDeals}
              renderItem={(deal) => (
                <List.Item>
                  <Text strong>{deal.name}</Text> · {deal.stage} · {formatAmount(deal.amount)}
                </List.Item>
              )}
            />
          )}
        </Card>

        <Card title="Event participation" size="small" style={{ marginTop: 16 }}>
          {intelligence.eventParticipation.length === 0 ? (
            <SubtleText>No recorded event participation.</SubtleText>
          ) : (
            <List
              dataSource={intelligence.eventParticipation}
              renderItem={(event) => (
                <List.Item>
                  <Text strong>{event.eventName}</Text> · {event.role}
                  {event.viaPersonName ? ` via ${event.viaPersonName}` : ''}
                </List.Item>
              )}
            />
          )}
        </Card>

        <Card title="Warm introductions" size="small" style={{ marginTop: 16 }}>
          {intelligence.warmIntroductions.length === 0 ? (
            <SubtleText>No warm introduction paths found in the graph.</SubtleText>
          ) : (
            <List
              dataSource={intelligence.warmIntroductions}
              renderItem={(intro) => (
                <List.Item>
                  <Link to={entityProfilePath('person', intro.contactId)}>{intro.contactName}</Link> —{' '}
                  {intro.connectionSummary}
                </List.Item>
              )}
            />
          )}
        </Card>

        <Card title="Memory items" size="small" style={{ marginTop: 16 }}>
          {intelligence.memoryItems.length === 0 ? (
            <SubtleText>No linked memory items.</SubtleText>
          ) : (
            <List
              dataSource={intelligence.memoryItems}
              renderItem={(item) => (
                <List.Item>
                  <Link to={memoryItemPath(item.memoryItemId)}>{item.title}</Link> · {item.contentType}
                </List.Item>
              )}
            />
          )}
        </Card>
      </PageCard>
    </PageContainer>
  );
}
