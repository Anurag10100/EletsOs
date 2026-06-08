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
import { listMemoryContentTypes, listMemoryItems } from '../memory/api';
import type { MemoryContentType, MemoryItemSummary, MemorySortBy } from '../memory/api';
import { memoryItemPath } from '../routes/paths';

const { Text } = Typography;

function formatDate(value: string | null): string {
  if (!value) {
    return '—';
  }
  return new Date(value).toLocaleDateString();
}

/** Organizational Memory content library — browse, filter, and upload entry point. */
export function ContentLibraryPage() {
  const [items, setItems] = useState<MemoryItemSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [contentTypes, setContentTypes] = useState<MemoryContentType[]>([]);
  const [query, setQuery] = useState('');
  const [contentType, setContentType] = useState('');
  const [source, setSource] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<MemorySortBy>('recent');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const pageSize = 20;
  const hasFilters = Boolean(query.trim() || contentType || source || dateFrom || dateTo);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await listMemoryItems({
        q: query.trim() || undefined,
        contentType: contentType ? (contentType as MemoryContentType) : undefined,
        source: source.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        sortBy,
        page,
        pageSize,
      });
      setItems(response.items);
      setTotal(response.total);
    } catch {
      setError('Unable to load the content library.');
    } finally {
      setLoading(false);
    }
  }, [contentType, dateFrom, dateTo, page, query, sortBy, source]);

  useEffect(() => {
    void listMemoryContentTypes()
      .then(setContentTypes)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  function handleSearchSubmit() {
    setPage(1);
    void loadItems();
  }

  function clearFilters() {
    setQuery('');
    setContentType('');
    setSource('');
    setDateFrom('');
    setDateTo('');
    setSortBy('recent');
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title="Content Library"
          subtitle="Browse captured knowledge from uploads and connected integrations."
          actions={
            <Link to={memoryItemPath('upload')}>
              <Button type="primary">Upload content</Button>
            </Link>
          }
        />

        <Form layout="vertical" onFinish={handleSearchSubmit} style={{ marginTop: 24 }}>
          <Space wrap align="start">
            <Form.Item label="Search" style={{ marginBottom: 0 }}>
              <Input.Search
                placeholder="Search title or content"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onSearch={handleSearchSubmit}
                allowClear
                style={{ width: 240 }}
              />
            </Form.Item>
            <Form.Item label="Type" style={{ marginBottom: 0 }}>
              <Select
                value={contentType || undefined}
                placeholder="All types"
                onChange={(value) => setContentType(value ?? '')}
                allowClear
                style={{ minWidth: 140 }}
                options={[
                  { value: '', label: 'All types' },
                  ...contentTypes.map((type) => ({ value: type, label: type })),
                ]}
              />
            </Form.Item>
            <Form.Item label="Source" style={{ marginBottom: 0 }}>
              <Input
                placeholder="Source (upload, gmail…)"
                value={source}
                onChange={(event) => setSource(event.target.value)}
                style={{ width: 180 }}
              />
            </Form.Item>
            <Form.Item label="From" style={{ marginBottom: 0 }}>
              <Input
                type="date"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
              />
            </Form.Item>
            <Form.Item label="To" style={{ marginBottom: 0 }}>
              <Input
                type="date"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
              />
            </Form.Item>
            <Form.Item label="Sort" style={{ marginBottom: 0 }}>
              <Select
                value={sortBy}
                onChange={(value) => setSortBy(value as MemorySortBy)}
                style={{ minWidth: 160 }}
                options={[
                  { value: 'recent', label: 'Most recent' },
                  { value: 'content_type', label: 'Content type' },
                  { value: 'content_date', label: 'Content date' },
                ]}
              />
            </Form.Item>
            <Form.Item label=" " style={{ marginBottom: 0 }}>
              <Space>
                <Button htmlType="submit">Apply</Button>
                {hasFilters ? <Button onClick={clearFilters}>Clear filters</Button> : null}
              </Space>
            </Form.Item>
          </Space>
        </Form>

        {loading ? <Spin tip="Loading library…" style={{ marginTop: 16 }} /> : null}
        {error ? <ErrorAlert message={error} /> : null}

        {!loading && !error && items.length === 0 ? (
          <Empty
            description={
              <>
                <Typography.Title level={4}>No memory items yet</Typography.Title>
                <SubtleText>
                  Upload a document or connect an integration to start building your library.
                </SubtleText>
              </>
            }
            style={{ marginTop: 24 }}
          >
            <Link to={memoryItemPath('upload')}>
              <Button type="primary">Upload content</Button>
            </Link>
          </Empty>
        ) : null}

        {!loading && items.length > 0 ? (
          <>
            <SubtleText>
              {total} item{total === 1 ? '' : 's'}
              {hasFilters ? ' matching your filters' : ''}
            </SubtleText>
            <Table
              style={{ marginTop: 16 }}
              rowKey="id"
              dataSource={items}
              pagination={false}
              columns={[
                {
                  title: 'Title',
                  dataIndex: 'title',
                  render: (title: string, record) => (
                    <Link to={memoryItemPath(record.id)}>{title}</Link>
                  ),
                },
                { title: 'Type', dataIndex: 'contentType' },
                { title: 'Source', dataIndex: 'source' },
                {
                  title: 'Date',
                  render: (_, record) => formatDate(record.contentAt ?? record.createdAt),
                },
                {
                  title: 'Links',
                  render: (_, record) => record.links.filter((link) => link.confirmed).length,
                },
                { title: 'Status', dataIndex: 'processingStatus' },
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
