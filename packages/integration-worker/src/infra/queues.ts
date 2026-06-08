import { Queue, Worker, type ConnectionOptions, type Job } from 'bullmq';

export const QUEUE_NAMES = {
  syncTrigger: 'integration-sync-trigger',
  dataDelivery: 'integration-data',
} as const;

export interface IntegrationSyncTriggerPayload {
  integration: string;
  scope?: string;
  triggeredBy?: string;
  dealId?: string;
}

export interface IntegrationQueues {
  connectionOptions: ConnectionOptions;
  syncTrigger: Queue<IntegrationSyncTriggerPayload>;
  dataDelivery: Queue<object>;
}

export function createRedisConnectionOptions(redisUrl: string): ConnectionOptions {
  return { url: redisUrl, maxRetriesPerRequest: null };
}

export function createIntegrationQueues(connectionOptions: ConnectionOptions): IntegrationQueues {
  return {
    connectionOptions,
    syncTrigger: new Queue<IntegrationSyncTriggerPayload>(QUEUE_NAMES.syncTrigger, {
      connection: connectionOptions,
    }),
    dataDelivery: new Queue<object>(QUEUE_NAMES.dataDelivery, {
      connection: connectionOptions,
    }),
  };
}

export type SyncTriggerProcessor = (job: Job<IntegrationSyncTriggerPayload>) => Promise<void>;

export function createSyncTriggerWorker(
  connectionOptions: ConnectionOptions,
  processor: SyncTriggerProcessor
): Worker<IntegrationSyncTriggerPayload> {
  return new Worker<IntegrationSyncTriggerPayload>(QUEUE_NAMES.syncTrigger, processor, {
    connection: connectionOptions,
  });
}

export async function closeIntegrationQueues(queues: IntegrationQueues): Promise<void> {
  await Promise.all([queues.syncTrigger.close(), queues.dataDelivery.close()]);
}
