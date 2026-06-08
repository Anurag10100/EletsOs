import type { Redis } from 'ioredis';
import {
  GRAPH_INGESTION_EVENTS_CHANNEL,
  type GraphIngestionEvent,
  type GraphIngestionEventType,
} from './channels.js';

export async function publishGraphIngestionEvent(
  redisCache: Redis,
  event: Omit<GraphIngestionEvent, 'at'> & { at?: string }
): Promise<void> {
  const payload: GraphIngestionEvent = {
    ...event,
    at: event.at ?? new Date().toISOString(),
  };
  await redisCache.publish(GRAPH_INGESTION_EVENTS_CHANNEL, JSON.stringify(payload));
}

export async function publishPersonIngestionEvent(
  redisCache: Redis,
  integration: string,
  personId: string,
  action: 'created' | 'updated'
): Promise<void> {
  const type: GraphIngestionEventType =
    action === 'created' ? 'PersonRecordCreated' : 'PersonRecordUpdated';
  await publishGraphIngestionEvent(redisCache, { type, integration, entityId: personId });
}

export async function publishOrganizationIngestionEvent(
  redisCache: Redis,
  integration: string,
  organizationId: string,
  action: 'created' | 'updated'
): Promise<void> {
  const type: GraphIngestionEventType =
    action === 'created' ? 'OrganizationRecordCreated' : 'OrganizationRecordUpdated';
  await publishGraphIngestionEvent(redisCache, { type, integration, entityId: organizationId });
}

export async function publishRelationshipIngestionEvent(
  redisCache: Redis,
  integration: string,
  fromId: string
): Promise<void> {
  await publishGraphIngestionEvent(redisCache, {
    type: 'RelationshipCreated',
    integration,
    entityId: fromId,
  });
}
