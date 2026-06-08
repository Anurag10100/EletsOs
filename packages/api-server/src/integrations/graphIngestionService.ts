import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import type { RedisClients } from '../infra/redis.js';
import { scanAndQueueDuplicatesForNode } from '../graph/duplicateDetectionService.js';
import {
  ingestRelationship,
  upsertOrganizationFromIntegration,
  upsertPersonFromIntegration,
} from '../graph/ingestionRepository.js';
import type {
  IntegrationDataMessage,
  NormalizedContactRecord,
  NormalizedOrganizationRecord,
  NormalizedRelationshipRecord,
} from './messages.js';
import {
  markIntegrationSyncFailure,
  markIntegrationSyncSuccess,
} from './integrationSyncStateRepository.js';
import {
  publishOrganizationIngestionEvent,
  publishPersonIngestionEvent,
  publishRelationshipIngestionEvent,
} from './ingestionEventPublisher.js';
import { ingestNormalizedDealRecord } from '../deals/dealIngestionService.js';
import { ingestLinkedInProfile } from './linkedinProfileIngestionService.js';
import { upsertSignals } from '../opportunities/signalRepository.js';
import { updateSignalSourceHealth } from '../opportunities/signalSourceRepository.js';
import {
  ingestEmailThread,
  ingestFormSubmission,
  ingestMessageThread,
} from '../memory/memoryIngestionService.js';
import { dispatchMemoryItemProcessing } from '../memory/memoryProcessingService.js';

interface BatchTrackerEntry {
  integration: string;
  personIds: Set<string>;
  organizationIds: Set<string>;
}

export class IngestionBatchTracker {
  private readonly batches = new Map<string, BatchTrackerEntry>();

  trackPerson(batchId: string | undefined, integration: string, personId: string): void {
    if (!batchId) {
      return;
    }
    const entry = this.ensureBatch(batchId, integration);
    entry.personIds.add(personId);
  }

  trackOrganization(batchId: string | undefined, integration: string, organizationId: string): void {
    if (!batchId) {
      return;
    }
    const entry = this.ensureBatch(batchId, integration);
    entry.organizationIds.add(organizationId);
  }

  consume(batchId: string): BatchTrackerEntry | null {
    const entry = this.batches.get(batchId) ?? null;
    this.batches.delete(batchId);
    return entry;
  }

  private ensureBatch(batchId: string, integration: string): BatchTrackerEntry {
    const existing = this.batches.get(batchId);
    if (existing) {
      return existing;
    }
    const entry: BatchTrackerEntry = {
      integration,
      personIds: new Set(),
      organizationIds: new Set(),
    };
    this.batches.set(batchId, entry);
    return entry;
  }
}

export interface GraphIngestionDependencies {
  neo4j: Driver;
  postgres: pg.Pool;
  redis: RedisClients;
  aiAgentServiceUrl: string;
  batchTracker?: IngestionBatchTracker;
}

export interface GraphIngestionOutcome {
  integration: string;
  messageType: IntegrationDataMessage['type'];
  skipped?: boolean;
}

export async function processIntegrationDataMessage(
  deps: GraphIngestionDependencies,
  message: IntegrationDataMessage
): Promise<GraphIngestionOutcome> {
  const batchTracker = deps.batchTracker ?? new IngestionBatchTracker();

  try {
    switch (message.type) {
      case 'NormalizedContactRecord':
        await processContactRecord(deps, batchTracker, message);
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type };
      case 'NormalizedOrganizationRecord':
        await processOrganizationRecord(deps, batchTracker, message);
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type };
      case 'NormalizedRelationshipRecord':
        await processRelationshipRecord(deps, message);
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type };
      case 'IntegrationIngestionBatchComplete':
        await processBatchComplete(deps, batchTracker, message.integration, message.batchId);
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type };
      case 'SyncTriggerAcknowledged':
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type, skipped: true };
      case 'NormalizedDealRecord': {
        const ownerResult = await deps.postgres.query<{ id: string }>(
          `SELECT id FROM users WHERE role IN ('admin', 'manager') ORDER BY created_at ASC LIMIT 1`
        );
        await ingestNormalizedDealRecord(
          deps.postgres,
          message,
          ownerResult.rows[0]?.id ?? null,
          { neo4j: deps.neo4j, redisCache: deps.redis.cache }
        );
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type };
      }
      case 'NormalizedEmailThread': {
        const memoryItemId = await ingestEmailThread(deps.postgres, deps.neo4j, message);
        await dispatchMemoryItemProcessing(
          { postgres: deps.postgres, aiAgentServiceUrl: deps.aiAgentServiceUrl },
          { memoryItemId, userId: null }
        );
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type };
      }
      case 'NormalizedMessageThread': {
        const memoryItemId = await ingestMessageThread(deps.postgres, deps.neo4j, message);
        await dispatchMemoryItemProcessing(
          { postgres: deps.postgres, aiAgentServiceUrl: deps.aiAgentServiceUrl },
          { memoryItemId, userId: null }
        );
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type };
      }
      case 'NormalizedFormSubmission': {
        const memoryItemId = await ingestFormSubmission(deps.postgres, deps.neo4j, message);
        await dispatchMemoryItemProcessing(
          { postgres: deps.postgres, aiAgentServiceUrl: deps.aiAgentServiceUrl },
          { memoryItemId, userId: null }
        );
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type };
      }
      case 'NormalizedLinkedInProfile': {
        await ingestLinkedInProfile(deps.neo4j, message);
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type };
      }
      case 'NormalizedMarketSignal': {
        await upsertSignals(deps.postgres, [
          {
            source: message.source,
            externalId: message.externalId,
            title: message.title,
            body: message.body,
            vertical: message.vertical,
            observedAt: message.observedAt,
          },
        ]);
        await updateSignalSourceHealth(deps.postgres, message.source, {
          healthy: true,
          lastError: null,
        });
        await markIntegrationSyncSuccess(deps.postgres, message.integration);
        return { integration: message.integration, messageType: message.type };
      }
    }
  } catch (error) {
    const integration = 'integration' in message ? message.integration : 'unknown';
    const errorMessage = error instanceof Error ? error.message : 'Unknown ingestion error';
    await markIntegrationSyncFailure(deps.postgres, integration, errorMessage);
    throw error;
  }
}

async function processContactRecord(
  deps: GraphIngestionDependencies,
  batchTracker: IngestionBatchTracker,
  message: NormalizedContactRecord
): Promise<void> {
  const result = await upsertPersonFromIntegration(deps.neo4j, message);
  batchTracker.trackPerson(message.batchId, message.integration, result.person.id);

  await publishPersonIngestionEvent(
    deps.redis.cache,
    message.integration,
    result.person.id,
    result.action
  );

  if (!message.batchId) {
    await scanAndQueueDuplicatesForNode(deps.neo4j, deps.postgres, 'person', result.person.id);
  }
}

async function processOrganizationRecord(
  deps: GraphIngestionDependencies,
  batchTracker: IngestionBatchTracker,
  message: NormalizedOrganizationRecord
): Promise<void> {
  const result = await upsertOrganizationFromIntegration(deps.neo4j, message);
  batchTracker.trackOrganization(message.batchId, message.integration, result.organization.id);

  await publishOrganizationIngestionEvent(
    deps.redis.cache,
    message.integration,
    result.organization.id,
    result.action
  );

  if (!message.batchId) {
    await scanAndQueueDuplicatesForNode(
      deps.neo4j,
      deps.postgres,
      'organization',
      result.organization.id
    );
  }
}

async function processRelationshipRecord(
  deps: GraphIngestionDependencies,
  message: NormalizedRelationshipRecord
): Promise<void> {
  const { outcome, fromId } = await ingestRelationship(deps.neo4j, message);
  if (outcome === 'created' && fromId) {
    await publishRelationshipIngestionEvent(deps.redis.cache, message.integration, fromId);
  }
}

async function processBatchComplete(
  deps: GraphIngestionDependencies,
  batchTracker: IngestionBatchTracker,
  integration: string,
  batchId: string
): Promise<void> {
  const batch = batchTracker.consume(batchId);
  if (!batch) {
    return;
  }

  for (const personId of batch.personIds) {
    await scanAndQueueDuplicatesForNode(deps.neo4j, deps.postgres, 'person', personId);
  }
  for (const organizationId of batch.organizationIds) {
    await scanAndQueueDuplicatesForNode(deps.neo4j, deps.postgres, 'organization', organizationId);
  }

  console.log(
    `[graph-ingestion] batch complete integration=${integration} batchId=${batchId} people=${batch.personIds.size} orgs=${batch.organizationIds.size}`
  );
}
