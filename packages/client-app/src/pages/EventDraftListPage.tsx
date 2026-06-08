import { Button, Empty, Spin, Table, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
import { listEventDrafts, type EventDraftSummary } from '../events/api';
import { eventBriefPath, eventDraftPath, paths } from '../routes/paths';

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

/** List of event drafts with status and navigation to the editor. */
export function EventDraftListPage() {
  const [drafts, setDrafts] = useState<EventDraftSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listEventDrafts()
      .then(setDrafts)
      .catch(() => setError('Unable to load event drafts.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title="Event Drafts"
          subtitle="AI-generated event plans awaiting review and activation."
          actions={
            <Link to={eventBriefPath()}>
              <Button type="primary">New event brief</Button>
            </Link>
          }
        />

        {loading ? <Spin tip="Loading drafts…" style={{ marginTop: 16 }} /> : null}
        {error ? <ErrorAlert message={error} /> : null}

        {!loading && drafts.length === 0 ? (
          <Empty
            description={
              <>
                <Typography.Title level={4}>No event drafts yet</Typography.Title>
                <SubtleText>Submit an Event Brief to generate your first structured plan.</SubtleText>
              </>
            }
            style={{ marginTop: 24 }}
          >
            <Link to={eventBriefPath()}>
              <Button type="primary">Create event brief</Button>
            </Link>
          </Empty>
        ) : null}

        {!loading && drafts.length > 0 ? (
          <Table
            style={{ marginTop: 16 }}
            rowKey="id"
            dataSource={drafts}
            pagination={false}
            columns={[
              {
                title: 'Title',
                render: (_, draft) => <Link to={eventDraftPath(draft.id)}>{draft.title}</Link>,
              },
              { title: 'Vertical', dataIndex: 'vertical' },
              { title: 'Status', dataIndex: 'status' },
              {
                title: 'Created',
                render: (_, draft) => formatDate(draft.createdAt),
              },
            ]}
          />
        ) : null}

        <SubtleText style={{ display: 'block', marginTop: 16 }}>
          <Link to={paths.opportunities}>Back to opportunities</Link>
        </SubtleText>
      </PageCard>
    </PageContainer>
  );
}
