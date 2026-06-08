/** Redis pub/sub channel for memory item lifecycle events. */
export const MEMORY_EVENTS_CHANNEL = 'eletsos:memory:events';

export type MemoryEventType = 'MemoryItemReady' | 'MemoryItemFailed';

export interface MemoryLifecycleEvent {
  type: MemoryEventType;
  memoryItemId: string;
  userId: string | null;
  at: string;
}
