import {
  Button,
  Card,
  Col,
  Form,
  Input,
  List,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
import {
  createDeal,
  getDeal,
  listActiveEvents,
  listPipelineDeals,
  listSponsorOrganizations,
  PIPELINE_STAGES,
  resolveDealConflict,
  STAGE_LABELS,
  updateDealStage,
  type DealStage,
  type DealSummary,
  type DealSyncConflict,
} from '../deals/api';
import { useAuth } from '../auth/AuthContext';

const { Text } = Typography;

function formatAmount(value: string | null): string {
  if (!value) {
    return '—';
  }
  return `₹${Number(value).toLocaleString('en-IN')}`;
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

/** Revenue pipeline — deals by stage with filters, detail panel, and conflict resolution. */
export function PipelinePage() {
  const { user } = useAuth();
  const [deals, setDeals] = useState<DealSummary[]>([]);
  const [stages, setStages] = useState<DealStage[]>(PIPELINE_STAGES);
  const [staleDays, setStaleDays] = useState(14);
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<DealSummary | null>(null);
  const [conflicts, setConflicts] = useState<DealSyncConflict[]>([]);
  const [events, setEvents] = useState<Array<{ id: string; title: string }>>([]);
  const [organizations, setOrganizations] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);

  const [eventId, setEventId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [stageFilter, setStageFilter] = useState<DealStage | ''>('');
  const [amountMin, setAmountMin] = useState('');
  const [amountMax, setAmountMax] = useState('');

  const [newName, setNewName] = useState('');
  const [newEventId, setNewEventId] = useState('');
  const [newOrganizationId, setNewOrganizationId] = useState('');
  const [newStage, setNewStage] = useState<DealStage>('prospecting');
  const [newAmount, setNewAmount] = useState('');

  const dealsByStage = useMemo(() => {
    const grouped = new Map<DealStage, DealSummary[]>();
    for (const stage of stages) {
      grouped.set(stage, []);
    }
    for (const deal of deals) {
      const bucket = grouped.get(deal.stage);
      if (bucket) {
        bucket.push(deal);
      }
    }
    return grouped;
  }, [deals, stages]);

  const loadPipeline = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await listPipelineDeals({
        eventId: eventId || undefined,
        ownerId: ownerId || undefined,
        stage: stageFilter || undefined,
        amountMin: amountMin ? Number(amountMin) : undefined,
        amountMax: amountMax ? Number(amountMax) : undefined,
      });
      setDeals(response.deals);
      setStages(response.stages);
      setStaleDays(response.staleDays);
    } catch {
      setError('Unable to load the pipeline.');
    } finally {
      setLoading(false);
    }
  }, [amountMax, amountMin, eventId, ownerId, stageFilter]);

  useEffect(() => {
    void loadPipeline();
  }, [loadPipeline]);

  useEffect(() => {
    void Promise.all([listActiveEvents(), listSponsorOrganizations()])
      .then(([eventList, orgList]) => {
        setEvents(eventList.map((event) => ({ id: event.id, title: event.title })));
        setOrganizations(orgList.map((org) => ({ id: org.id, name: org.name })));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!selectedDealId) {
      setSelectedDeal(null);
      setConflicts([]);
      return;
    }
    void getDeal(selectedDealId)
      .then((response) => {
        setSelectedDeal(response.deal);
        setConflicts(response.conflicts);
      })
      .catch(() => setError('Unable to load deal details.'));
  }, [selectedDealId]);

  function handleFilterSubmit() {
    void loadPipeline();
  }

  async function handleCreateDeal() {
    if (!newName.trim() || !newEventId || !newOrganizationId || creating) {
      return;
    }

    setCreating(true);
    setError(null);
    try {
      const result = await createDeal({
        name: newName.trim(),
        eventId: newEventId,
        organizationId: newOrganizationId,
        stage: newStage,
        amount: newAmount ? Number(newAmount) : null,
        ownerId: user?.id,
      });
      setShowCreate(false);
      setNewName('');
      setNewAmount('');
      setSelectedDealId(result.deal.id);
      await loadPipeline();
    } catch {
      setError('Unable to create this deal.');
    } finally {
      setCreating(false);
    }
  }

  async function handleStageAction(stage: 'won' | 'lost') {
    if (!selectedDeal) {
      return;
    }
    try {
      const result = await updateDealStage(selectedDeal.id, stage);
      setSelectedDeal(result.deal);
      await loadPipeline();
    } catch {
      setError(`Unable to mark deal as ${stage}.`);
    }
  }

  async function handleResolveConflict(conflictId: string, choice: 'local' | 'remote') {
    if (!selectedDeal) {
      return;
    }
    try {
      const result = await resolveDealConflict(selectedDeal.id, conflictId, choice);
      setSelectedDeal(result.deal);
      setConflicts((current) => current.filter((item) => item.id !== conflictId));
      await loadPipeline();
    } catch {
      setError('Unable to resolve the sync conflict.');
    }
  }

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title="Revenue Pipeline"
          subtitle={`Active deals by stage — stale after ${staleDays} days without activity.`}
          actions={
            <Button type="primary" onClick={() => setShowCreate(true)}>
              New deal
            </Button>
          }
        />

        <Form layout="vertical" onFinish={handleFilterSubmit} style={{ marginTop: 24 }}>
          <Row gutter={16}>
            <Col xs={24} sm={12} md={8}>
              <Form.Item label="Event" htmlFor="pipeline-event">
                <Select
                  id="pipeline-event"
                  value={eventId || undefined}
                  placeholder="All events"
                  onChange={(value) => setEventId(value ?? '')}
                  allowClear
                  options={[
                    { value: '', label: 'All events' },
                    ...events.map((event) => ({ value: event.id, label: event.title })),
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item label="Owner ID" htmlFor="pipeline-owner">
                <Input
                  id="pipeline-owner"
                  value={ownerId}
                  onChange={(event) => setOwnerId(event.target.value)}
                  placeholder={user?.id ?? 'Owner user id'}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item label="Stage" htmlFor="pipeline-stage">
                <Select
                  id="pipeline-stage"
                  value={stageFilter || undefined}
                  placeholder="All stages"
                  onChange={(value) => setStageFilter((value ?? '') as DealStage | '')}
                  allowClear
                  options={[
                    { value: '', label: 'All stages' },
                    ...PIPELINE_STAGES.map((stage) => ({ value: stage, label: STAGE_LABELS[stage] })),
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item label="Min value" htmlFor="pipeline-min">
                <Input
                  id="pipeline-min"
                  type="number"
                  value={amountMin}
                  onChange={(event) => setAmountMin(event.target.value)}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item label="Max value" htmlFor="pipeline-max">
                <Input
                  id="pipeline-max"
                  type="number"
                  value={amountMax}
                  onChange={(event) => setAmountMax(event.target.value)}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item label=" ">
                <Button htmlType="submit">Apply filters</Button>
              </Form.Item>
            </Col>
          </Row>
        </Form>

        {error ? <ErrorAlert message={error} /> : null}
        {loading ? <Spin tip="Loading pipeline…" style={{ marginTop: 16 }} /> : null}

        {!loading && deals.length === 0 ? (
          <SubtleText>No deals yet. Create your first deal to start building the pipeline.</SubtleText>
        ) : null}

        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          {stages.map((stage) => (
            <Col key={stage} xs={24} md={12} lg={8}>
              <Card
                size="small"
                title={
                  <Space>
                    <Text strong>{STAGE_LABELS[stage]}</Text>
                    <Tag>{(dealsByStage.get(stage) ?? []).length} deals</Tag>
                  </Space>
                }
              >
                <List
                  dataSource={dealsByStage.get(stage) ?? []}
                  locale={{ emptyText: 'No deals' }}
                  renderItem={(deal) => (
                    <List.Item>
                      <Space direction="vertical" size={0}>
                        <Button type="link" style={{ padding: 0, height: 'auto' }} onClick={() => setSelectedDealId(deal.id)}>
                          <Text strong>{deal.name}</Text>
                        </Button>
                        <SubtleText>
                          {formatAmount(deal.amount)} · {deal.eventTitle ?? 'No event'} ·{' '}
                          {deal.ownerName ?? 'Unassigned'} · {formatDate(deal.lastActivityAt)}
                        </SubtleText>
                        {deal.stale ? <Tag color="error">Stale</Tag> : null}
                        {deal.hasOpenConflict ? <Tag color="warning">Sync conflict</Tag> : null}
                      </Space>
                    </List.Item>
                  )}
                />
              </Card>
            </Col>
          ))}
        </Row>

        {selectedDeal ? (
          <Card title={selectedDeal.name} style={{ marginTop: 24 }}>
            <SubtleText>
              {STAGE_LABELS[selectedDeal.stage]} · {formatAmount(selectedDeal.amount)} ·{' '}
              {selectedDeal.eventTitle ?? 'No event'}
            </SubtleText>
            <SubtleText>
              Owner: {selectedDeal.ownerName ?? 'Unassigned'} · Last activity:{' '}
              {formatDate(selectedDeal.lastActivityAt)}
            </SubtleText>

            <Space style={{ marginTop: 16 }}>
              <Button type="primary" onClick={() => void handleStageAction('won')}>
                Mark won
              </Button>
              <Button onClick={() => void handleStageAction('lost')}>Mark lost</Button>
              <Button onClick={() => setSelectedDealId(null)}>Close</Button>
            </Space>

            {conflicts.length > 0 ? (
              <>
                <Typography.Title level={5} style={{ marginTop: 24 }}>
                  HubSpot sync conflicts
                </Typography.Title>
                {conflicts.map((conflict) => (
                  <Card key={conflict.id} size="small" style={{ marginTop: 8 }}>
                    <p>
                      <Text strong>{conflict.fieldName}</Text>
                    </p>
                    <p>EletsOS: {String(conflict.localValue)}</p>
                    <p>HubSpot: {String(conflict.remoteValue)}</p>
                    <Space>
                      <Button onClick={() => void handleResolveConflict(conflict.id, 'local')}>
                        Keep EletsOS
                      </Button>
                      <Button onClick={() => void handleResolveConflict(conflict.id, 'remote')}>
                        Keep HubSpot
                      </Button>
                    </Space>
                  </Card>
                ))}
              </>
            ) : null}
          </Card>
        ) : null}

        {showCreate ? (
          <Card title="Create deal" style={{ marginTop: 24 }}>
            <Form layout="vertical" onFinish={() => void handleCreateDeal()} style={{ maxWidth: 480 }}>
              <Form.Item label="Deal name" htmlFor="deal-name" required>
                <Input id="deal-name" value={newName} onChange={(event) => setNewName(event.target.value)} />
              </Form.Item>

              <Form.Item label="Event" htmlFor="deal-event" required>
                <Select
                  id="deal-event"
                  value={newEventId || undefined}
                  placeholder="Select event"
                  onChange={(value) => setNewEventId(value ?? '')}
                  options={events.map((event) => ({ value: event.id, label: event.title }))}
                />
              </Form.Item>

              <Form.Item label="Sponsor organization" htmlFor="deal-org" required>
                <Select
                  id="deal-org"
                  value={newOrganizationId || undefined}
                  placeholder="Select organization"
                  onChange={(value) => setNewOrganizationId(value ?? '')}
                  options={organizations.map((org) => ({ value: org.id, label: org.name }))}
                />
              </Form.Item>

              <Form.Item label="Stage" htmlFor="deal-stage">
                <Select
                  id="deal-stage"
                  value={newStage}
                  onChange={(value) => setNewStage(value as DealStage)}
                  options={PIPELINE_STAGES.map((stage) => ({ value: stage, label: STAGE_LABELS[stage] }))}
                />
              </Form.Item>

              <Form.Item label="Value (INR)" htmlFor="deal-amount">
                <Input
                  id="deal-amount"
                  type="number"
                  value={newAmount}
                  onChange={(event) => setNewAmount(event.target.value)}
                />
              </Form.Item>

              <Space>
                <Button type="primary" htmlType="submit" loading={creating}>
                  {creating ? 'Creating…' : 'Create deal'}
                </Button>
                <Button onClick={() => setShowCreate(false)}>Cancel</Button>
              </Space>
            </Form>
          </Card>
        ) : null}
      </PageCard>
    </PageContainer>
  );
}
