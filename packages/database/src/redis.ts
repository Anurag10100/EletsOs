/**
 * Redis logical-database conventions for EletsOS.
 *
 * Per the Data Layer blueprint (ADR-003), the durable job queue must survive
 * restarts (AOF persistence is enabled on the instance in docker-compose.yml),
 * while cache and pub/sub are loss-tolerant. We separate them by logical DB:
 *
 *   - DB 0: durable job queues (BullMQ, Celery broker/backend)
 *   - DB 1: ephemeral cache + WebSocket pub/sub fan-out
 *
 * Connection strings are provided via REDIS_URL (queue) and REDIS_CACHE_URL (cache).
 */
export const REDIS_DB = {
  queue: 0,
  cache: 1,
} as const;

export type RedisLogicalDb = keyof typeof REDIS_DB;
