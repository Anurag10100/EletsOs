import { Worker, type ConnectionOptions, type Job } from 'bullmq';
import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import type { RedisClients } from '../infra/redis.js';
import {
  GraphIngestionDependencies,
  IngestionBatchTracker,
  processIntegrationDataMessage,
} from './graphIngestionService.js';
import { INTEGRATION_DATA_QUEUE, parseIntegrationDataMessage } from './messages.js';

export function createRedisConnectionOptions(redisUrl: string): ConnectionOptions {
  return { url: redisUrl, maxRetriesPerRequest: null };
}

export interface GraphIngestionConsumer {
  worker: Worker<Record<string, unknown>>;
  close: () => Promise<void>;
}

export function createGraphIngestionConsumer(
  connectionOptions: ConnectionOptions,
  deps: {
    neo4j: Driver;
    postgres: pg.Pool;
    redis: RedisClients;
    aiAgentServiceUrl: string;
  }
): GraphIngestionConsumer {
  const batchTracker = new IngestionBatchTracker();
  const serviceDeps: GraphIngestionDependencies = { ...deps, batchTracker };

  const worker = new Worker<Record<string, unknown>>(
    INTEGRATION_DATA_QUEUE,
    async (job: Job<Record<string, unknown>>) => {
      const message = parseIntegrationDataMessage(job.data);
      if (!message) {
        console.warn(
          `[graph-ingestion] skipping job ${job.id}: unrecognized payload type=${String(job.data.type)}`
        );
        return;
      }

      const outcome = await processIntegrationDataMessage(serviceDeps, message);
      console.log(
        `[graph-ingestion] processed job=${job.id} type=${outcome.messageType} integration=${outcome.integration}`
      );
    },
    {
      connection: connectionOptions,
      concurrency: 2,
    }
  );

  worker.on('failed', (job, error) => {
    console.error(
      `[graph-ingestion] job ${job?.id ?? 'unknown'} failed: ${error instanceof Error ? error.message : String(error)}`
    );
  });

  return {
    worker,
    close: async () => {
      await worker.close();
    },
  };
}
