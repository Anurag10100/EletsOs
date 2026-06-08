import { Button, Form, Input, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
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

  async function handleSubmit() {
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
    return <Spin tip="Loading opportunity context…" />;
  }

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title="Event Brief"
          subtitle={
            <>
              <SubtleText>
                <Link to={paths.eventDrafts}>Event drafts</Link>
              </SubtleText>
              <br />
              Provide the minimum details to generate a five-section event plan.
            </>
          }
        />

        <Form layout="vertical" onFinish={() => void handleSubmit()} style={{ marginTop: 24, maxWidth: 480 }}>
          <Form.Item label="Event title" htmlFor="brief-title" required>
            <Input
              id="brief-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Form.Item>

          <Form.Item label="Target vertical" htmlFor="brief-vertical" required>
            <Input
              id="brief-vertical"
              value={vertical}
              onChange={(event) => setVertical(event.target.value)}
            />
          </Form.Item>

          <Form.Item label="Geographic focus (optional)" htmlFor="brief-geo">
            <Input
              id="brief-geo"
              value={geographicFocus}
              onChange={(event) => setGeographicFocus(event.target.value)}
            />
          </Form.Item>

          <Form.Item label="Target date (optional)" htmlFor="brief-date">
            <Input
              id="brief-date"
              type="date"
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
            />
          </Form.Item>

          {opportunityId ? (
            <SubtleText>Pre-filled from opportunity {opportunityId}</SubtleText>
          ) : null}

          <Button type="primary" htmlType="submit" loading={submitting} style={{ marginTop: 16 }}>
            {submitting ? 'Generating draft…' : 'Generate event draft'}
          </Button>
        </Form>

        {error ? <ErrorAlert message={error} /> : null}
      </PageCard>
    </PageContainer>
  );
}
