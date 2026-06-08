import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  InputNumber,
  List,
  Row,
  Select,
  Space,
  Spin,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  createOrganization,
  createPerson,
  listOrganizationsDirectory,
  listPeopleDirectory,
  listTopics,
  searchDirectory,
} from '../graph/api';
import type { DirectoryRecord, DirectorySearchResult, TopicNode } from '../graph/types';
import { entityProfilePath, GraphApiError } from '../graph/types';
import { accountIntelligencePath } from '../routes/paths';

const { Title, Text, Paragraph } = Typography;

type DirectoryTab = 'people' | 'organizations';

/** Ecosystem Graph directory — tabs, search, filters, and create forms. */
export function DirectoryPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<DirectoryTab>('people');
  const [query, setQuery] = useState('');
  const [topicId, setTopicId] = useState('');
  const [sector, setSector] = useState('');
  const [results, setResults] = useState<DirectorySearchResult[]>([]);
  const [records, setRecords] = useState<DirectoryRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [topics, setTopics] = useState<TopicNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [personName, setPersonName] = useState('');
  const [personEmail, setPersonEmail] = useState('');
  const [orgName, setOrgName] = useState('');
  const [orgSector, setOrgSector] = useState('');
  const [messageText, setMessageText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [duplicatePrompt, setDuplicatePrompt] = useState<string | null>(null);
  const [orgSortBy, setOrgSortBy] = useState<'recent' | 'sponsorScore'>('recent');
  const [minSponsorScore, setMinSponsorScore] = useState<number | null>(null);

  const pageSize = 20;
  const isFiltering = Boolean(query.trim() || topicId || sector);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response =
        tab === 'people'
          ? await listPeopleDirectory(page, pageSize)
          : await listOrganizationsDirectory(page, pageSize, {
              sortBy: orgSortBy,
              minSponsorScore: minSponsorScore ?? undefined,
            });
      setRecords(response.items);
      setTotal(response.total);
    } catch {
      setError('Unable to load directory.');
    } finally {
      setLoading(false);
    }
  }, [minSponsorScore, orgSortBy, page, tab]);

  useEffect(() => {
    void listTopics()
      .then(setTopics)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (isFiltering) {
      return;
    }
    void loadDirectory();
  }, [isFiltering, loadDirectory]);

  async function runSearch(nextQuery: string, nextTopicId = topicId, nextSector = sector) {
    setQuery(nextQuery);
    if (!nextQuery.trim() && !nextTopicId && !nextSector) {
      setResults([]);
      setSearching(false);
      void loadDirectory();
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const items = await searchDirectory({
        q: nextQuery.trim() || undefined,
        topicId: nextTopicId || undefined,
        sector: nextSector || undefined,
      });
      setResults(items);
    } catch {
      setError('Search failed.');
    } finally {
      setSearching(false);
    }
  }

  async function handleCreatePerson(confirmDuplicate = false) {
    setError(null);
    setMessageText(null);
    setDuplicatePrompt(null);
    try {
      const person = await createPerson({
        name: personName,
        email: personEmail || undefined,
        confirmDuplicate,
      });
      setPersonName('');
      setPersonEmail('');
      message.success(`Added ${person.name} to the graph.`);
      navigate(entityProfilePath('person', person.id));
    } catch (err) {
      if (err instanceof GraphApiError && err.code === 'POTENTIAL_DUPLICATE') {
        setDuplicatePrompt('A similar person already exists. Create anyway?');
        return;
      }
      setError('Failed to create person.');
    }
  }

  async function handleCreateOrganization(confirmDuplicate = false) {
    setError(null);
    setMessageText(null);
    setDuplicatePrompt(null);
    try {
      const organization = await createOrganization({
        name: orgName,
        sector: orgSector || undefined,
        confirmDuplicate,
      });
      setOrgName('');
      setOrgSector('');
      message.success(`Added ${organization.name} to the graph.`);
      navigate(entityProfilePath('organization', organization.id));
    } catch (err) {
      if (err instanceof GraphApiError && err.code === 'POTENTIAL_DUPLICATE') {
        setDuplicatePrompt('A similar organization already exists. Create anyway?');
        return;
      }
      setError('Failed to create organization.');
    }
  }

  function clearFilters() {
    setQuery('');
    setTopicId('');
    setSector('');
    setResults([]);
    setPage(1);
  }

  const visibleItems: Array<{
    id: string;
    name: string;
    subtitle: string | null;
    updatedAt: string;
    entityType: 'person' | 'organization';
    sponsorScoreConfidence?: 'high' | 'low' | null;
  }> = isFiltering
    ? results
        .filter((item) => item.entityType === (tab === 'people' ? 'person' : 'organization'))
        .map((item) => ({
          id: item.id,
          name: item.name,
          subtitle: item.primaryOrganization ?? item.subtitle,
          updatedAt: item.updatedAt,
          entityType: item.entityType,
        }))
    : records.map((item) => ({
        id: item.id,
        name: item.name,
        subtitle:
          tab === 'organizations' && item.sponsorScoreLikelihood !== null && item.sponsorScoreLikelihood !== undefined
            ? `Sponsor score ${Math.round(item.sponsorScoreLikelihood * 100)}%${
                item.sponsorScoreConfidence === 'low' ? ' · low confidence' : ''
              }`
            : item.primaryOrganization ?? item.email ?? item.sector ?? null,
        updatedAt: item.updatedAt,
        entityType: tab === 'people' ? 'person' : 'organization',
        sponsorScoreConfidence: item.sponsorScoreConfidence ?? null,
      }));

  const showEmpty = !loading && !searching && visibleItems.length === 0;

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Title level={2} style={{ marginTop: 0 }}>
          Ecosystem Directory
        </Title>
        <Text type="secondary">
          {isFiltering ? `${results.length} search results` : `${total} ${tab} records`}
        </Text>
      </div>

      <Tabs
        activeKey={tab}
        onChange={(key) => {
          setTab(key as DirectoryTab);
          setPage(1);
          clearFilters();
        }}
        items={[
          { key: 'people', label: 'People' },
          { key: 'organizations', label: 'Organizations' },
        ]}
      />

      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Input.Search
          placeholder="Name, email, title, organization…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onSearch={(value) => void runSearch(value)}
          allowClear
        />
        <Space wrap>
          <Select
            placeholder="Topic tag"
            value={topicId || undefined}
            onChange={(value) => {
              const next = value ?? '';
              setTopicId(next);
              void runSearch(query, next, sector);
            }}
            allowClear
            style={{ minWidth: 180 }}
            options={[{ value: '', label: 'All topics' }, ...topics.map((t) => ({ value: t.id, label: t.name }))]}
          />
          <Input
            placeholder="Sector (e.g. Events)"
            value={sector}
            onChange={(event) => {
              const value = event.target.value;
              setSector(value);
              void runSearch(query, topicId, value);
            }}
            style={{ width: 200 }}
          />
          {isFiltering ? (
            <Button onClick={clearFilters}>Clear filters</Button>
          ) : null}
          {tab === 'organizations' && !isFiltering ? (
            <>
              <Select
                value={orgSortBy}
                onChange={(value) => {
                  setOrgSortBy(value);
                  setPage(1);
                }}
                style={{ minWidth: 180 }}
                options={[
                  { value: 'recent', label: 'Recently updated' },
                  { value: 'sponsorScore', label: 'Sponsor score' },
                ]}
              />
              <InputNumber
                min={0}
                max={1}
                step={0.1}
                placeholder="Min sponsor score"
                value={minSponsorScore}
                onChange={(value) => {
                  setMinSponsorScore(value);
                  setPage(1);
                }}
              />
            </>
          ) : null}
        </Space>
      </Space>

      {loading || searching ? <Spin tip="Loading…" /> : null}
      {messageText ? <Alert type="success" message={messageText} showIcon /> : null}
      {error ? <Alert type="error" message={error} showIcon /> : null}
      {duplicatePrompt ? (
        <Alert
          type="warning"
          message={
            <Space>
              {duplicatePrompt}
              <Button
                size="small"
                onClick={() => {
                  if (tab === 'people') {
                    void handleCreatePerson(true);
                  } else {
                    void handleCreateOrganization(true);
                  }
                }}
              >
                Create anyway
              </Button>
            </Space>
          }
          showIcon
        />
      ) : null}

      <Row gutter={[16, 16]}>
        <Col xs={24} md={12}>
          <Card title="Add person">
            <Form layout="vertical" onFinish={() => void handleCreatePerson()}>
              <Form.Item label="Full name" required>
                <Input value={personName} onChange={(e) => setPersonName(e.target.value)} />
              </Form.Item>
              <Form.Item label="Email">
                <Input type="email" value={personEmail} onChange={(e) => setPersonEmail(e.target.value)} />
              </Form.Item>
              <Button type="primary" htmlType="submit">
                Create person
              </Button>
            </Form>
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card title="Add organization">
            <Form layout="vertical" onFinish={() => void handleCreateOrganization()}>
              <Form.Item label="Organization name" required>
                <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} />
              </Form.Item>
              <Form.Item label="Sector">
                <Input value={orgSector} onChange={(e) => setOrgSector(e.target.value)} />
              </Form.Item>
              <Button type="primary" htmlType="submit">
                Create organization
              </Button>
            </Form>
          </Card>
        </Col>
      </Row>

      <Card title={isFiltering ? 'Search results' : tab === 'people' ? 'People' : 'Organizations'}>
        {showEmpty ? (
          <Empty
            description={
              isFiltering
                ? 'No matches. Try broadening your search or clearing filters.'
                : `No records yet. Add the first ${tab === 'people' ? 'person' : 'organization'} or connect an integration.`
            }
          />
        ) : (
          <List
            dataSource={visibleItems}
            renderItem={(item) => (
              <List.Item>
                <List.Item.Meta
                  title={
                    <Link to={entityProfilePath(item.entityType, item.id)}>
                      <strong>{item.name}</strong>
                    </Link>
                  }
                  description={
                    <Space direction="vertical" size={0}>
                      {item.entityType === 'organization' ? (
                        <Link to={accountIntelligencePath(item.id)}>Account intelligence</Link>
                      ) : null}
                      {item.subtitle ? <Text>{item.subtitle}</Text> : null}
                      {item.sponsorScoreConfidence === 'low' ? (
                        <Tag color="warning">Low-confidence sponsor score</Tag>
                      ) : null}
                      <Text type="secondary">Updated {item.updatedAt}</Text>
                    </Space>
                  }
                />
              </List.Item>
            )}
          />
        )}
        {!isFiltering && total > pageSize ? (
          <Space style={{ marginTop: 16 }}>
            <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Text>
              Page {page} of {Math.ceil(total / pageSize)}
            </Text>
            <Button disabled={page >= Math.ceil(total / pageSize)} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </Space>
        ) : null}
      </Card>
    </Space>
  );
}
