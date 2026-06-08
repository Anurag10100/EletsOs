import type { Redis } from 'ioredis';
import { WORKSPACE_EVENTS_CHANNEL, type WorkspaceLifecycleEvent } from './channels.js';

export async function publishWorkspaceEvent(
  redisCache: Redis,
  payload: WorkspaceLifecycleEvent
): Promise<void> {
  await redisCache.publish(WORKSPACE_EVENTS_CHANNEL, JSON.stringify(payload));
}
