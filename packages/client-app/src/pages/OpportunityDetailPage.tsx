import { Button, Card, Form, Input, List, Space, Spin, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
import {
  actOnOpportunity,
  dismissOpportunity,
  getOpportunity,
  type OpportunityDetail,
} from '../opportunities/api';
import { eventDraftPath, paths } from '../routes/paths';

const { Paragraph, Text } = Typography;
const { TextArea } = Input;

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

  async function handleDismiss() {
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
    return <Spin tip="Loading opportunity…" />;
  }

  if (!opportunity) {
    return (
      <PageContainer>
        <PageCard>
          <ErrorAlert message={error ?? 'Opportunity not found.'} />
          <Link to={paths.opportunities}>Back to feed</Link>
        </PageCard>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title={opportunity.title}
          subtitle={
            <>
              <SubtleText>
                <Link to={paths.opportunities}>Opportunity Feed</Link>
              </SubtleText>
              <br />
              {opportunity.vertical ?? 'General'} ·{' '}
              {opportunity.confidence !== null
                ? `${Math.round(opportunity.confidence * 100)}% confidence`
                : 'Confidence pending'}
              {opportunity.resurfacedAt ? ' · Resurfaced with new evidence' : ''}
            </>
          }
          actions={
            opportunity.status === 'active' ? (
              <Space>
                <Button type="primary" disabled={actionPending} onClick={() => void handleActOn()}>
                  Create Event
                </Button>
                <Button disabled={actionPending} onClick={() => setShowDismissForm((value) => !value)}>
                  Dismiss
                </Button>
              </Space>
            ) : undefined
          }
        />

        {error ? <ErrorAlert message={error} /> : null}

        {opportunity.summary ? (
          <Card title="Summary" size="small" style={{ marginTop: 24 }}>
            <Paragraph>{opportunity.summary}</Paragraph>
          </Card>
        ) : null}

        {opportunity.recommendedAction ? (
          <Card title="Recommended action" size="small" style={{ marginTop: 16 }}>
            <Paragraph>{opportunity.recommendedAction}</Paragraph>
          </Card>
        ) : null}

        <Card title="Supporting signals" size="small" style={{ marginTop: 16 }}>
          {opportunity.signals.length === 0 ? (
            <SubtleText>No linked signals yet.</SubtleText>
          ) : (
            <List
              dataSource={opportunity.signals}
              renderItem={(signal) => (
                <List.Item>
                  <List.Item.Meta
                    title={<Text strong>{signal.title}</Text>}
                    description={
                      <Space direction="vertical" size={0}>
                        <Text>{signal.source}</Text>
                        <Paragraph style={{ marginBottom: 0 }}>
                          {signal.body ?? 'No excerpt available.'}
                        </Paragraph>
                        <SubtleText>Observed {formatDate(signal.observedAt)}</SubtleText>
                      </Space>
                    }
                  />
                </List.Item>
              )}
            />
          )}
        </Card>

        {showDismissForm ? (
          <Form layout="vertical" onFinish={() => void handleDismiss()} style={{ marginTop: 16, maxWidth: 480 }}>
            <Form.Item label="Dismiss reason (optional)" htmlFor="dismiss-reason">
              <TextArea
                id="dismiss-reason"
                rows={2}
                value={dismissReason}
                onChange={(event) => setDismissReason(event.target.value)}
                placeholder="Not aligned with current portfolio…"
              />
            </Form.Item>
            <Button htmlType="submit" disabled={actionPending}>
              Confirm dismiss
            </Button>
          </Form>
        ) : null}
      </PageCard>
    </PageContainer>
  );
}
