import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Form,
  List,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from 'antd';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  dismissDuplicateCandidate,
  getDuplicateComparison,
  listDuplicateCandidates,
  mergeDuplicateCandidate,
} from '../graph/api';
import type { DuplicateCandidate, FieldSource } from '../graph/types';
import { entityProfilePath } from '../graph/types';
import { paths } from '../routes/paths';

const { Title, Text } = Typography;

const PERSON_FIELDS = ['name', 'email', 'title'] as const;
const ORG_FIELDS = ['name', 'website', 'sector'] as const;

function DuplicatesQueue() {
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<DuplicateCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listDuplicateCandidates()
      .then(setCandidates)
      .catch(() => setError('Unable to load duplicate queue.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <Spin tip="Loading duplicates queue…" />;
  }

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Title level={2} style={{ marginTop: 0 }}>
          Duplicate Review Queue
        </Title>
        <Text type="secondary">Review potential duplicate records before merging.</Text>
      </div>
      {error ? <Alert type="error" message={error} showIcon /> : null}
      {candidates.length === 0 ? (
        <Empty description="No pending duplicates. The graph looks clean." />
      ) : (
        <List
          dataSource={candidates}
          renderItem={(candidate) => (
            <List.Item
              actions={[
                <Button key="review" type="link" onClick={() => navigate(`/duplicates/${candidate.id}`)}>
                  Review pair
                </Button>,
              ]}
            >
              <List.Item.Meta
                title={<Tag>{candidate.entityType}</Tag>}
                description={
                  <>
                    {candidate.nodeIdA} ↔ {candidate.nodeIdB}
                    {candidate.matchScore ? (
                      <Text type="secondary"> · Match score: {candidate.matchScore.toFixed(2)}</Text>
                    ) : null}
                  </>
                }
              />
            </List.Item>
          )}
        />
      )}
    </Space>
  );
}

function DuplicateReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [comparison, setComparison] = useState<Awaited<ReturnType<typeof getDuplicateComparison>> | null>(
    null
  );
  const [survivingNodeId, setSurvivingNodeId] = useState('');
  const [fieldSources, setFieldSources] = useState<Record<string, FieldSource>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      return;
    }
    void getDuplicateComparison(id)
      .then((data) => {
        setComparison(data);
        setSurvivingNodeId(data.candidate.nodeIdA);
        const fields =
          data.candidate.entityType === 'person' ? PERSON_FIELDS : ORG_FIELDS;
        const defaults: Record<string, FieldSource> = {};
        for (const field of fields) {
          defaults[field] = 'a';
        }
        setFieldSources(defaults);
      })
      .catch(() => setError('Unable to load duplicate comparison.'));
  }, [id]);

  if (!id) {
    return null;
  }

  if (!comparison) {
    return error ? <Alert type="error" message={error} showIcon /> : <Spin tip="Loading comparison…" />;
  }

  const fields =
    comparison.candidate.entityType === 'person' ? PERSON_FIELDS : ORG_FIELDS;

  async function handleMerge() {
    setError(null);
    try {
      const result = await mergeDuplicateCandidate(id!, {
        survivingNodeId,
        fieldSources,
      });
      message.success('Records merged successfully.');
      navigate(entityProfilePath(result.node.entityType, result.survivingNodeId));
    } catch {
      setError('Merge failed.');
    }
  }

  async function handleDismiss() {
    setError(null);
    try {
      await dismissDuplicateCandidate(id!);
      navigate(paths.duplicates);
    } catch {
      setError('Dismiss failed.');
    }
  }

  const nodeAItems = Object.entries(comparison.comparison.nodeA.properties)
    .filter(([, value]) => value)
    .map(([key, value]) => ({ key, label: key, children: value }));
  const nodeBItems = Object.entries(comparison.comparison.nodeB.properties)
    .filter(([, value]) => value)
    .map(([key, value]) => ({ key, label: key, children: value }));

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Text type="secondary">
          <Link to={paths.duplicates}>Duplicates</Link> / Review
        </Text>
        <Title level={2} style={{ marginTop: 8, marginBottom: 0 }}>
          Review duplicate pair
        </Title>
        <Text type="secondary">{comparison.candidate.entityType} records</Text>
      </div>

      <Row gutter={16}>
        <Col xs={24} md={12}>
          <Card title="Record A">
            <Title level={5}>{comparison.comparison.nodeA.name}</Title>
            <Descriptions column={1} size="small" items={nodeAItems} />
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card title="Record B">
            <Title level={5}>{comparison.comparison.nodeB.name}</Title>
            <Descriptions column={1} size="small" items={nodeBItems} />
          </Card>
        </Col>
      </Row>

      <Card title="Merge options">
        <Form layout="vertical">
          <Form.Item label="Surviving record">
            <Select
              value={survivingNodeId}
              onChange={setSurvivingNodeId}
              options={[
                { value: comparison.candidate.nodeIdA, label: 'Record A' },
                { value: comparison.candidate.nodeIdB, label: 'Record B' },
              ]}
            />
          </Form.Item>
          {fields.map((field) => (
            <Form.Item key={field} label={`${field} from`}>
              <Select
                value={fieldSources[field] ?? 'a'}
                onChange={(value) =>
                  setFieldSources((current) => ({
                    ...current,
                    [field]: value as FieldSource,
                  }))
                }
                options={[
                  { value: 'a', label: 'Record A' },
                  { value: 'b', label: 'Record B' },
                ]}
              />
            </Form.Item>
          ))}
          <Space>
            <Button type="primary" onClick={() => void handleMerge()}>
              Merge records
            </Button>
            <Button onClick={() => void handleDismiss()}>Dismiss suggestion</Button>
          </Space>
        </Form>
      </Card>

      {error ? <Alert type="error" message={error} showIcon /> : null}
    </Space>
  );
}

/** Duplicate detection review queue and merge workflow. */
export function DuplicatesPage() {
  const { user } = useAuth();
  const { id } = useParams();
  const canReview = user?.role === 'admin' || user?.role === 'manager';

  if (!canReview) {
    return (
      <Alert
        type="error"
        message="Access denied"
        description="Duplicate merge requires manager or admin permissions."
        showIcon
      />
    );
  }

  return id ? <DuplicateReview /> : <DuplicatesQueue />;
}
