import { Button, Empty, Form, Input, Select, Space, Spin, Table, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
import {
  listOpportunities,
  type OpportunityStatus,
  type OpportunitySummary,
} from '../opportunities/api';
import { opportunityPath } from '../routes/paths';

const { Text } = Typography;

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

  function handleFilterSubmit() {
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
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title="Opportunity Feed"
          subtitle="Market opportunities identified from external signals and ecosystem context."
        />

        <Form layout="vertical" onFinish={handleFilterSubmit} style={{ marginTop: 24 }}>
          <Space wrap align="start">
            <Form.Item label="Status" style={{ marginBottom: 0 }}>
              <Select
                value={status}
                onChange={(value) => setStatus(value as OpportunityStatus | 'all')}
                style={{ minWidth: 140 }}
                options={[
                  { value: 'active', label: 'Active' },
                  { value: 'in_progress', label: 'In progress' },
                  { value: 'dismissed', label: 'Dismissed' },
                  { value: 'all', label: 'All statuses' },
                ]}
              />
            </Form.Item>
            <Form.Item label="Vertical" style={{ marginBottom: 0 }}>
              <Input
                placeholder="Vertical (BFSI, Healthcare…)"
                value={vertical}
                onChange={(event) => setVertical(event.target.value)}
                style={{ width: 200 }}
              />
            </Form.Item>
            <Form.Item label="Min confidence" style={{ marginBottom: 0 }}>
              <Input
                type="number"
                min={0}
                max={1}
                step={0.05}
                placeholder="Min confidence"
                value={confidenceMin}
                onChange={(event) => setConfidenceMin(event.target.value)}
                style={{ width: 140 }}
              />
            </Form.Item>
            <Form.Item label="Max confidence" style={{ marginBottom: 0 }}>
              <Input
                type="number"
                min={0}
                max={1}
                step={0.05}
                placeholder="Max confidence"
                value={confidenceMax}
                onChange={(event) => setConfidenceMax(event.target.value)}
                style={{ width: 140 }}
              />
            </Form.Item>
            <Form.Item label="From" style={{ marginBottom: 0 }}>
              <Input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
            </Form.Item>
            <Form.Item label="To" style={{ marginBottom: 0 }}>
              <Input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
            </Form.Item>
            <Form.Item label=" " style={{ marginBottom: 0 }}>
              <Space>
                <Button htmlType="submit">Apply</Button>
                {hasFilters ? <Button onClick={clearFilters}>Clear filters</Button> : null}
              </Space>
            </Form.Item>
          </Space>
        </Form>

        {loading ? <Spin tip="Loading opportunities…" style={{ marginTop: 16 }} /> : null}
        {error ? <ErrorAlert message={error} /> : null}

        {!loading && !error && opportunities.length === 0 ? (
          <Empty
            description={
              <>
                <Typography.Title level={4}>No opportunities identified yet</Typography.Title>
                <SubtleText>
                  When the Opportunity Engine detects demand signals, they will appear here with
                  confidence scores and supporting evidence.
                </SubtleText>
              </>
            }
            style={{ marginTop: 24 }}
          />
        ) : null}

        {!loading && opportunities.length > 0 ? (
          <>
            <SubtleText>
              {total} opportunit{total === 1 ? 'y' : 'ies'}
              {hasFilters ? ' matching your filters' : ''}
            </SubtleText>
            <Table
              style={{ marginTop: 16 }}
              rowKey="id"
              dataSource={opportunities}
              pagination={false}
              columns={[
                {
                  title: 'Title',
                  render: (_, item) => (
                    <Link to={opportunityPath(item.id)}>
                      {item.title}
                      {item.resurfacedAt ? ' (resurfaced)' : ''}
                    </Link>
                  ),
                },
                {
                  title: 'Vertical',
                  render: (_, item) => item.vertical ?? '—',
                },
                {
                  title: 'Confidence',
                  render: (_, item) => formatConfidence(item.confidence),
                },
                { title: 'Signals', dataIndex: 'signalCount' },
                {
                  title: 'Generated',
                  render: (_, item) => formatDate(item.createdAt),
                },
                { title: 'Status', dataIndex: 'status' },
              ]}
            />
            <Space style={{ marginTop: 16 }}>
              <Button disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                Previous
              </Button>
              <Text>
                Page {page} of {totalPages}
              </Text>
              <Button
                disabled={page >= totalPages}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              >
                Next
              </Button>
            </Space>
          </>
        ) : null}
      </PageCard>
    </PageContainer>
  );
}
