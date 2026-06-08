import { FormEvent, useEffect, useState } from 'react';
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
import {
  entityProfilePath,
  GraphApiError,
} from '../graph/types';
import { accountIntelligencePath, paths as routePaths, memoryItemPath } from '../routes/paths';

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
  const [message, setMessage] = useState<string | null>(null);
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

  async function handleAssignTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!node || !selectedTopicId) {
      return;
    }
    setError(null);
    try {
      const updated = await assignTopicTag(node.id, selectedTopicId);
      setNode(updated);
      setMessage('Topic tag assigned.');
    } catch {
      setError('Failed to assign topic tag.');
    }
  }

  async function handleCreateTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newTopicName.trim()) {
      return;
    }
    setError(null);
    try {
      const topic = await createTopic(newTopicName);
      setTopics((items) => [...items, topic]);
      setSelectedTopicId(topic.id);
      setNewTopicName('');
      setMessage(`Created topic ${topic.name}.`);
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

  async function handleLinkEvent(event: FormEvent<HTMLFormElement>, confirmDuplicate = false) {
    event.preventDefault();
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
      setMessage('Event relationship linked.');
    } catch (err) {
      if (err instanceof GraphApiError && err.code === 'DUPLICATE_RELATIONSHIP') {
        setRelationshipConfirm(true);
        return;
      }
      setError('Failed to link event.');
    }
  }

  async function handleCreateEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      setMessage(`Created event ${created.name}.`);
    } catch {
      setError('Failed to create event.');
    }
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      setMessage('Profile updated.');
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
      <section className="page">
        <p className="directory-error">Invalid entity profile URL.</p>
        <Link to={routePaths.directory}>Back to directory</Link>
      </section>
    );
  }

  if (!node) {
    return (
      <section className="page entity-profile">
        <p className="page__meta">{error ?? 'Loading profile…'}</p>
      </section>
    );
  }

  const eventKinds =
    node.entityType === 'organization'
      ? ORG_EVENT_KINDS
      : node.entityType === 'person'
        ? PERSON_EVENT_KINDS
        : [];

  return (
    <section className="page entity-profile">
      <p className="page__meta">
        <Link to={routePaths.directory}>Directory</Link> / {node.entityType}
      </p>
      <h1>
        {node.name}
        {node.isStale ? <span className="entity-profile__stale"> Possibly stale</span> : null}
      </h1>
      <p className="page__meta">
        {node.entityType} · Updated {node.updatedAt}
      </p>
      {node.entityType === 'organization' ? (
        <p className="page__meta">
          <Link to={accountIntelligencePath(node.id)}>Account intelligence</Link>
        </p>
      ) : null}

      {Object.entries(node.properties).map(([key, value]) =>
        value ? (
          <p key={key} className="page__meta">
            {key}: {value}
          </p>
        ) : null
      )}

      {canTag ? (
        <section className="entity-profile__section">
          <h2>Topic tags</h2>
          {node.topics.length === 0 ? (
            <p className="page__meta">No topic tags assigned.</p>
          ) : (
            <ul className="directory-results__list">
              {node.topics.map((topic) => (
                <li key={topic.id} className="directory-results__item">
                  {topic.name}
                  <button type="button" onClick={() => void handleRemoveTopic(topic.id)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form className="directory-card entity-profile__form" onSubmit={handleAssignTopic}>
            <select
              value={selectedTopicId}
              onChange={(event) => setSelectedTopicId(event.target.value)}
              required
            >
              {topics.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.name}
                </option>
              ))}
            </select>
            <button type="submit">Assign tag</button>
          </form>
          {isManager ? (
            <form className="directory-card entity-profile__form" onSubmit={handleCreateTopic}>
              <input
                value={newTopicName}
                onChange={(event) => setNewTopicName(event.target.value)}
                placeholder="New topic name"
                required
              />
              <button type="submit">Create topic</button>
            </form>
          ) : null}
        </section>
      ) : null}

      {node.worksAt.length > 0 ? (
        <section className="entity-profile__section">
          <h2>Works at</h2>
          <ul className="directory-results__list">
            {node.worksAt.map((item) => (
              <li key={item.organizationId} className="directory-results__item">
                <Link to={entityProfilePath('organization', item.organizationId)}>
                  {item.organizationName}
                </Link>
                {item.title ? <p>{item.title}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {node.associatedPeople.length > 0 ? (
        <section className="entity-profile__section">
          <h2>Associated people</h2>
          <ul className="directory-results__list">
            {node.associatedPeople.map((person) => (
              <li key={person.id} className="directory-results__item">
                <Link to={entityProfilePath('person', person.id)}>{person.name}</Link>
                {person.title ? <p>{person.title}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="entity-profile__section">
        <h2>Engagement history</h2>
        {node.engagementHistory.length === 0 ? (
          <p className="page__meta">No event engagements recorded yet.</p>
        ) : (
          <ul className="directory-results__list">
            {node.engagementHistory.map((item) => (
              <li key={`${item.eventId}-${item.role}-${item.viaPersonName ?? ''}`} className="directory-results__item">
                <Link to={entityProfilePath('event', item.eventId)}>{item.eventName}</Link>
                <p>
                  {item.role.replaceAll('_', ' ')}
                  {item.eventDate ? ` · ${item.eventDate}` : ''}
                  {item.viaPersonName ? ` · via ${item.viaPersonName}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {node.entityType === 'person' || node.entityType === 'organization' ? (
        <section className="entity-profile__section">
          <h2>Linked memory</h2>
          {memoryItems.length === 0 ? (
            <p className="page__meta">No linked memory items yet.</p>
          ) : (
            <ul className="directory-results__list">
              {memoryItems.map((memoryItem) => (
                <li key={memoryItem.memoryItemId} className="directory-results__item">
                  <Link to={memoryItemPath(memoryItem.memoryItemId)}>{memoryItem.title}</Link>
                  <p>
                    {memoryItem.contentType}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="entity-profile__section">
        <h2>Relationships</h2>
        {node.relationships.length === 0 ? (
          <p className="page__meta">No graph relationships yet.</p>
        ) : (
          <ul className="directory-results__list">
            {node.relationships.map((rel) => {
              const fromId = rel.direction === 'outgoing' ? node.id : rel.node.id;
              const toId = rel.direction === 'outgoing' ? rel.node.id : node.id;
              return (
                <li
                  key={`${rel.direction}-${rel.kind}-${rel.node.id}`}
                  className="directory-results__item"
                >
                  <strong>{rel.kind.replaceAll('_', ' ')}</strong>
                  <span>{rel.direction}</span>
                  <Link to={entityProfilePath(rel.node.entityType, rel.node.id)}>
                    {rel.node.name}
                  </Link>
                  {rel.direction === 'outgoing' ? (
                    <button
                      type="button"
                      onClick={() =>
                        void deleteRelationship({
                          fromId,
                          toId,
                          kind: rel.kind as GraphRelationshipKind,
                        }).then(() => refreshNode(node.id))
                      }
                    >
                      Remove
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {canLinkEvents ? (
        <>
          <form
            className="directory-card entity-profile__form"
            onSubmit={(event) => void handleLinkEvent(event)}
          >
            <h2>Link event relationship</h2>
            <select
              value={relationshipKind}
              onChange={(event) =>
                setRelationshipKind(event.target.value as GraphRelationshipKind)
              }
            >
              {eventKinds.map((kind) => (
                <option key={kind} value={kind}>
                  {kind.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
            <select
              value={selectedEventId}
              onChange={(event) => setSelectedEventId(event.target.value)}
              required
            >
              {events.map((eventItem) => (
                <option key={eventItem.id} value={eventItem.id}>
                  {eventItem.name}
                </option>
              ))}
            </select>
            <button type="submit">Link relationship</button>
          </form>
          {relationshipConfirm ? (
            <p className="directory-error">
              This relationship already exists.{' '}
              <button
                type="button"
                onClick={() => {
                  if (!node || !selectedEventId) {
                    return;
                  }
                  void createRelationship({
                    fromId: node.id,
                    toId: selectedEventId,
                    kind: relationshipKind,
                    confirmDuplicate: true,
                  })
                    .then(setNode)
                    .then(() => {
                      setRelationshipConfirm(false);
                      setMessage('Event relationship linked.');
                    })
                    .catch(() => setError('Failed to link event.'));
                }}
              >
                Confirm duplicate
              </button>
            </p>
          ) : null}

          <form className="directory-card entity-profile__form" onSubmit={handleCreateEvent}>
            <h2>Create event</h2>
            <input
              value={eventName}
              onChange={(event) => setEventName(event.target.value)}
              placeholder="Event name"
              required
            />
            <input
              value={eventDate}
              onChange={(event) => setEventDate(event.target.value)}
              placeholder="Event date"
            />
            <button type="submit">Create event</button>
          </form>
        </>
      ) : null}

      <form className="directory-card entity-profile__form" onSubmit={handleSaveEdit}>
        <h2>Edit profile</h2>
        <input value={editName} onChange={(event) => setEditName(event.target.value)} required />
        {node.entityType === 'person' ? (
          <>
            <input value={editEmail} onChange={(event) => setEditEmail(event.target.value)} placeholder="Email" />
            <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} placeholder="Title" />
          </>
        ) : null}
        {node.entityType === 'organization' ? (
          <input value={editSector} onChange={(event) => setEditSector(event.target.value)} placeholder="Sector" />
        ) : null}
        <button type="submit">Save changes</button>
      </form>

      {isAdmin ? (
        <button type="button" className="entity-profile__delete" onClick={() => void handleDelete()}>
          Delete record
        </button>
      ) : null}

      {message ? <p className="directory-message">{message}</p> : null}
      {error ? <p className="directory-error">{error}</p> : null}
    </section>
  );
}
