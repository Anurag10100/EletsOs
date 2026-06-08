import { Queue } from 'bullmq';
import type { ConnectionOptions } from 'bullmq';

export const INTEGRATION_SYNC_TRIGGER_QUEUE = 'integration-sync-trigger' as const;

export interface DealSyncTriggerPayload {
  integration: 'hubspot';
  scope: string;
  triggeredBy?: string;
  dealId: string;
}

let syncTriggerQueue: Queue<DealSyncTriggerPayload> | null = null;

export function getDealSyncTriggerQueue(connectionOptions: ConnectionOptions): Queue<DealSyncTriggerPayload> {
  if (!syncTriggerQueue) {
    syncTriggerQueue = new Queue<DealSyncTriggerPayload>(INTEGRATION_SYNC_TRIGGER_QUEUE, {
      connection: connectionOptions,
    });
  }
  return syncTriggerQueue;
}

export async function publishDealSyncTrigger(
  connectionOptions: ConnectionOptions,
  input: DealSyncTriggerPayload
): Promise<void> {
  const queue = getDealSyncTriggerQueue(connectionOptions);
  await queue.add('DealSync', input, { removeOnComplete: 200 });
}
