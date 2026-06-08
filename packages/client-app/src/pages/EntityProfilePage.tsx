import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Form,
  Input,
  List,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Timeline,
  Typography,
  message,
} from 'antd';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  assignTopicTag,
  createEvent,
  createRelationship,
  createTopic,
  deleteOrganization,
  deletePerson,
  deleteRelationship,
  getGraphNode,
  listEvents,
  listTopics,
  removeTopicTag,
  updateOrganization,
  updatePerson,
} from '../graph/api';
import { listEntityMemoryItems } from '../memory/api';
import type { EventNode, GraphNodeDetail, GraphRelationshipKind, TopicNode } from '../graph/types';
import { entityProfilePath, GraphApiError } from '../graph/types';
import { accountIntelligencePath, paths as routePaths, memoryItemPath } from '../routes/paths';

const { Title, Text, Paragraph } = Typography;

function isGraphEntityType(value: string | undefined): value is GraphNodeDetail['entityType'] {
  return value === 'person' || value === 'organization' || value === 'topic' || value === 'event';
}

const PERSON_EVENT_KINDS: GraphRelationshipKind[] = ['attended', 'spoke_at', 'sponsored'];
const ORG_EVENT_KINDS: GraphRelationshipKind[] = ['sponsored', 'partnered_with'];

/** Entity profile — tags, relationships, engagement history, and editing. */
export function EntityProfilePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { entityType, id } = useParams();
  const [node, setNode] = useState<GraphNodeDetail | null>(null);
  const [topics, setTopics] = useState<TopicNode[]>([]);
  const [events, setEvents] = useState<EventNode[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [newTopicName, setNewTopicName] = useState('');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [relationshipKind, setRelationshipKind] = useState<GraphRelationshipKind>('attended');
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editSector, setEditSector] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [messageText, setMessageText] = useState<string | null>(null);
  const [relationshipConfirm, setRelationshipConfirm] = useState(false);
  const [memoryItems, setMemoryItems] = useState<
    Array<{ memoryItemId: string; title: string; contentType: string; confirmed: boolean }>
  >([]);

  const isAdmin = user?.role === 'admin';
  const isManager = user?.role === 'manager' || isAdmin;
  const canTag = node?.entityType === 'person' || node?.entityType === 'organization';
  const canLinkEvents = canTag;

  useEffect(() => {
    if (!id || !isGraphEntityType(entityType)) {
      return;
    }
    void (async () => {
      const [loadedNode, loadedTopics, loadedEvents] = await Promise.all([
        getGraphNode(id),
        listTopics(),
        listEvents(),
      ]);
      setNode(loadedNode);
      setTopics(loadedTopics);
      setEvents(loadedEvents);
      setSelectedTopicId(loadedTopics[0]?.id ?? '');
      setSelectedEventId(loadedEvents[0]?.id ?? '');
      setEditName(loadedNode.name);
      setEditEmail(loadedNode.properties.email ?? '');
      setEditTitle(loadedNode.properties.title ?? '');
      setEditSector(loadedNode.properties.sector ?? '');
      if (loadedNode.entityType === 'person' || loadedNode.entityType === 'organization') {
        const linkedMemory = await listEntityMemoryItems(id);
        setMemoryItems(linkedMemory);
      } else {
        setMemoryItems([]);
      }
    })().catch(() => {
      setError('Unable to load entity profile.');
    });
  }, [entityType, id]);

  async function refreshNode(nodeId: string) {
    const refreshed = await getGraphNode(nodeId);
    setNode(refreshed);
    return refreshed;
  }

  async function handleAssignTopic() {
    if (!node || !selectedTopicId) {
      return;
    }
    setError(null);
    try {
      const updated = await assignTopicTag(node.id, selectedTopicId);
      setNode(updated);
      message.success('Topic tag assigned.');
    } catch {
      setError('Failed to assign topic tag.');
    }
  }

  async function handleCreateTopic() {
    if (!newTopicName.trim()) {
      return;
    }
    setError(null);
    try {
      const topic = await createTopic(newTopicName);
      setTopics((items) => [...items, topic]);
      setSelectedTopicId(topic.id);
      setNewTopicName('');
      message.success(`Created topic ${topic.name}.`);
    } catch {
      setError('Failed to create topic.');
    }
  }

  async function handleRemoveTopic(topicId: string) {
    if (!node) {
      return;
    }
    setError(null);
    try {
      const updated = await removeTopicTag(node.id, topicId);
      setNode(updated);
    } catch {
      setError('Failed to remove topic tag.');
    }
  }

  async function handleLinkEvent(confirmDuplicate = false) {
    if (!node || !selectedEventId) {
      return;
    }
    setError(null);
    setRelationshipConfirm(false);
    try {
      const updated = await createRelationship({
        fromId: node.id,
        toId: selectedEventId,
        kind: relationshipKind,
        confirmDuplicate,
      });
      setNode(updated);
      message.success('Event relationship linked.');
    } catch (err) {
      if (err instanceof GraphApiError && err.code === 'DUPLICATE_RELATIONSHIP') {
        setRelationshipConfirm(true);
        return;
      }
      setError('Failed to link event.');
    }
  }

  async function handleCreateEvent() {
    setError(null);
    try {
      const created = await createEvent({
        name: eventName,
        eventDate: eventDate || undefined,
      });
      setEvents((items) => [...items, created]);
      setSelectedEventId(created.id);
      setEventName('');
      setEventDate('');
      message.success(`Created event ${created.name}.`);
    } catch {
      setError('Failed to create event.');
    }
  }

  async function handleSaveEdit() {
    if (!node) {
      return;
    }
    setError(null);
    try {
      if (node.entityType === 'person') {
        await updatePerson(node.id, {
          name: editName,
          email: editEmail || null,
          title: editTitle || null,
        });
      } else if (node.entityType === 'organization') {
        await updateOrganization(node.id, {
          name: editName,
          sector: editSector || null,
        });
      }
      await refreshNode(node.id);
      message.success('Profile updated.');
    } catch {
      setError('Failed to update profile.');
    }
  }

  async function handleDelete() {
    if (!node || !isAdmin) {
      return;
    }
    const label = node.entityType === 'organization' ? 'organization' : 'person';
    if (!window.confirm(`Delete this ${label}? Associated links will be removed.`)) {
      return;
    }
    setError(null);
    try {
      if (node.entityType === 'person') {
        await deletePerson(node.id);
      } else if (node.entityType === 'organization') {
        await deleteOrganization(node.id);
      }
      navigate(routePaths.directory);
    } catch {
      setError('Failed to delete record.');
    }
  }

  if (!isGraphEntityType(entityType) || !id) {
    return (
      <Alert
        type="error"
        message="Invalid entity profile URL."
        action={<Link to={routePaths.directory}>Back to directory</Link>}
        showIcon
      />
    );
  }

  if (!node) {
    return error ? (
      <Alert type="error" message={error} showIcon />
    ) : (
      <Spin tip="Loading profile…" />
    );
  }

  const eventKinds =
    node.entityType === 'organization'
      ? ORG_EVENT_KINDS
      : node.entityType === 'person'
        ? PERSON_EVENT_KINDS
        : [];

  const propertyItems = Object.entries(node.properties)
    .filter(([, value]) => value)
    .map(([key, value]) => ({ key, label: key, children: value }));

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Text type="secondary">
          <Link to={routePaths.directory}>Directory</Link> / {node.entityType}
        </Text>
        <Title level={2} style={{ marginTop: 8, marginBottom: 0 }}>
          {node.name}
          {node.isStale ? <Tag color="warning">Possibly stale</Tag> : null}
        </Title>
        <Text type="secondary">
          {node.entityType} · Updated {node.updatedAt}
        </Text>
        {node.entityType === 'organization' ? (
          <Paragraph style={{ marginBottom: 0 }}>
            <Link to={accountIntelligencePath(node.id)}>Account intelligence</Link>
          </Paragraph>
        ) : null}
      </div>

      {propertyItems.length > 0 ? <Descriptions column={1} size="small" items={propertyItems} /> : null}

      {canTag ? (
        <Card title="Topic tags">
          {node.topics.length === 0 ? (
            <Empty description="No topic tags assigned." image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <Space wrap style={{ marginBottom: 16 }}>
              {node.topics.map((topic) => (
                <Tag
                  key={topic.id}
                  closable
                  onClose={() => void handleRemoveTopic(topic.id)}
                >
                  {topic.name}
                </Tag>
              ))}
            </Space>
          )}
          <Form layout="inline" onFinish={() => void handleAssignTopic()}>
            <Form.Item>
              <Select
                value={selectedTopicId}
                onChange={setSelectedTopicId}
                style={{ minWidth: 200 }}
                options={topics.map((topic) => ({ value: topic.id, label: topic.name }))}
              />
            </Form.Item>
            <Form.Item>
              <Button type="primary" htmlType="submit">
                Assign tag
              </Button>
            </Form.Item>
          </Form>
          {isManager ? (
            <Form layout="inline" style={{ marginTop: 12 }} onFinish={() => void handleCreateTopic()}>
              <Form.Item>
                <Input
                  value={newTopicName}
                  onChange={(event) => setNewTopicName(event.target.value)}
                  placeholder="New topic name"
                />
              </Form.Item>
              <Form.Item>
                <Button htmlType="submit">Create topic</Button>
              </Form.Item>
            </Form>
          ) : null}
        </Card>
      ) : null}

      {node.worksAt.length > 0 ? (
        <Card title="Works at">
          <List
            dataSource={node.worksAt}
            renderItem={(item) => (
              <List.Item>
                <Link to={entityProfilePath('organization', item.organizationId)}>
                  {item.organizationName}
                </Link>
                {item.title ? <Text type="secondary"> — {item.title}</Text> : null}
              </List.Item>
            )}
          />
        </Card>
      ) : null}

      {node.associatedPeople.length > 0 ? (
        <Card title="Associated people">
          <List
            dataSource={node.associatedPeople}
            renderItem={(person) => (
              <List.Item>
                <Link to={entityProfilePath('person', person.id)}>{person.name}</Link>
                {person.title ? <Text type="secondary"> — {person.title}</Text> : null}
              </List.Item>
            )}
          />
        </Card>
      ) : null}

      <Card title="Engagement history">
        {node.engagementHistory.length === 0 ? (
          <Empty description="No event engagements recorded yet." image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <Timeline
            items={node.engagementHistory.map((item) => ({
              children: (
                <>
                  <Link to={entityProfilePath('event', item.eventId)}>{item.eventName}</Link>
                  <Paragraph style={{ marginBottom: 0 }}>
                    {item.role.replaceAll('_', ' ')}
                    {item.eventDate ? ` · ${item.eventDate}` : ''}
                    {item.viaPersonName ? ` · via ${item.viaPersonName}` : ''}
                  </Paragraph>
                </>
              ),
            }))}
          />
        )}
      </Card>

      {node.entityType === 'person' || node.entityType === 'organization' ? (
        <Card title="Linked memory">
          {memoryItems.length === 0 ? (
            <Empty description="No linked memory items yet." image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <List
              dataSource={memoryItems}
              renderItem={(memoryItem) => (
                <List.Item>
                  <List.Item.Meta
                    title={<Link to={memoryItemPath(memoryItem.memoryItemId)}>{memoryItem.title}</Link>}
                    description={memoryItem.contentType}
                  />
                </List.Item>
              )}
            />
          )}
        </Card>
      ) : null}

      <Card title="Relationships">
        {node.relationships.length === 0 ? (
          <Empty description="No graph relationships yet." image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <List
            dataSource={node.relationships}
            renderItem={(rel) => {
              const fromId = rel.direction === 'outgoing' ? node.id : rel.node.id;
              const toId = rel.direction === 'outgoing' ? rel.node.id : node.id;
              return (
                <List.Item
                  actions={
                    rel.direction === 'outgoing'
                      ? [
                          <Button
                            key="remove"
                            type="link"
                            danger
                            onClick={() =>
                              void deleteRelationship({
                                fromId,
                                toId,
                                kind: rel.kind as GraphRelationshipKind,
                              }).then(() => refreshNode(node.id))
                            }
                          >
                            Remove
                          </Button>,
                        ]
                      : undefined
                  }
                >
                  <Tag>{rel.kind.replaceAll('_', ' ')}</Tag>
                  <Tag>{rel.direction}</Tag>
                  <Link to={entityProfilePath(rel.node.entityType, rel.node.id)}>{rel.node.name}</Link>
                </List.Item>
              );
            }}
          />
        )}
      </Card>

      {canLinkEvents ? (
        <>
          <Card title="Link event relationship">
            <Form layout="vertical" onFinish={() => void handleLinkEvent()}>
              <Form.Item label="Relationship kind">
                <Select
                  value={relationshipKind}
                  onChange={(value) => setRelationshipKind(value)}
                  options={eventKinds.map((kind) => ({
                    value: kind,
                    label: kind.replaceAll('_', ' '),
                  }))}
                />
              </Form.Item>
              <Form.Item label="Event">
                <Select
                  value={selectedEventId}
                  onChange={setSelectedEventId}
                  options={events.map((eventItem) => ({ value: eventItem.id, label: eventItem.name }))}
                />
              </Form.Item>
              <Button type="primary" htmlType="submit">
                Link relationship
              </Button>
            </Form>
          </Card>
          {relationshipConfirm ? (
            <Alert
              type="warning"
              message={
                <Space>
                  This relationship already exists.
                  <Button size="small" onClick={() => void handleLinkEvent(true)}>
                    Confirm duplicate
                  </Button>
                </Space>
              }
              showIcon
            />
          ) : null}

          <Card title="Create event">
            <Form layout="vertical" onFinish={() => void handleCreateEvent()}>
              <Form.Item label="Event name" required>
                <Input value={eventName} onChange={(e) => setEventName(e.target.value)} />
              </Form.Item>
              <Form.Item label="Event date">
                <Input value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
              </Form.Item>
              <Button type="primary" htmlType="submit">
                Create event
              </Button>
            </Form>
          </Card>
        </>
      ) : null}

      <Card title="Edit profile">
        <Form layout="vertical" onFinish={() => void handleSaveEdit()}>
          <Form.Item label="Name" required>
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
          </Form.Item>
          {node.entityType === 'person' ? (
            <>
              <Form.Item label="Email">
                <Input value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
              </Form.Item>
              <Form.Item label="Title">
                <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
              </Form.Item>
            </>
          ) : null}
          {node.entityType === 'organization' ? (
            <Form.Item label="Sector">
              <Input value={editSector} onChange={(e) => setEditSector(e.target.value)} />
            </Form.Item>
          ) : null}
          <Button type="primary" htmlType="submit">
            Save changes
          </Button>
        </Form>
      </Card>

      {isAdmin ? (
        <Button danger onClick={() => void handleDelete()}>
          Delete record
        </Button>
      ) : null}

      {messageText ? <Alert type="success" message={messageText} showIcon /> : null}
      {error ? <Alert type="error" message={error} showIcon /> : null}
    </Space>
  );
}
