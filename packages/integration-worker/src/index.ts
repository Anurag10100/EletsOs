import type { Server } from 'node:http';
import type { Worker } from 'bullmq';
import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import { loadEnv } from './config/env.js';
import { createNeo4jDriver, closeNeo4j } from './infra/neo4j.js';
import { createPostgresPool, closePostgresPool } from './infra/postgres.js';
import {
  closeIntegrationQueues,
  createIntegrationQueues,
  createRedisConnectionOptions,
  createSyncTriggerWorker,
  type IntegrationQueues,
} from './infra/queues.js';
import { OAuthTokenRepository } from './oauth/tokenRepository.js';
import { createWebhookServer } from './server/app.js';
import { createSyncTriggerProcessor } from './workers/syncTriggerWorker.js';
import { isMainModule } from './util/cli.js';

export interface IntegrationWorkerRuntime {
  env: ReturnType<typeof loadEnv>;
  pool: pg.Pool;
  queues: IntegrationQueues;
  worker: Worker;
  server: Server;
  hubspotSyncTimer: ReturnType<typeof setInterval> | null;
  gmailSyncTimer: ReturnType<typeof setInterval> | null;
  zohoSyncTimer: ReturnType<typeof setInterval> | null;
  whatsappSyncTimer: ReturnType<typeof setInterval> | null;
  linkedinSyncTimer: ReturnType<typeof setInterval> | null;
  neo4j: Driver | null;
}

export async function startIntegrationWorker(): Promise<IntegrationWorkerRuntime> {
  const env = loadEnv();
  const pool = createPostgresPool(env.DATABASE_URL);
  const tokenRepository = new OAuthTokenRepository(pool, env.OAUTH_ENCRYPTION_KEY);

  const connectionOptions = createRedisConnectionOptions(env.REDIS_URL);
  const queues = createIntegrationQueues(connectionOptions);
  const neo4j = createNeo4jDriver(env);
  const processorDeps = { env, pool, queues, tokenRepository, neo4j };
  const processor = createSyncTriggerProcessor(processorDeps);
  const worker = createSyncTriggerWorker(connectionOptions, processor);

  worker.on('failed', (job, err) => {
    console.error(`[integration-worker] job ${job?.id} failed`, err);
  });

  const app = createWebhookServer({ ...processorDeps, tokenRepository });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(env.WEBHOOK_PORT, () => {
      console.log(
        `[integration-worker] listening on port ${env.WEBHOOK_PORT} (${env.NODE_ENV}); BullMQ worker active`
      );
      resolve(s);
    });
  });

  const scheduleHubspotSync = () => {
    void queues.syncTrigger
      .add(
        'hubspot-scheduled-sync',
        { integration: 'hubspot', scope: 'scheduled', triggeredBy: 'scheduler' },
        { removeOnComplete: 50 }
      )
      .catch((error) => {
        console.error('[integration-worker] failed to enqueue HubSpot sync', error);
      });
  };

  const hubspotSyncTimer =
    env.NODE_ENV === 'test'
      ? null
      : setInterval(scheduleHubspotSync, env.HUBSPOT_SYNC_INTERVAL_MS);

  if (hubspotSyncTimer && env.HUBSPOT_CLIENT_ID) {
    scheduleHubspotSync();
  }

  const scheduleGmailSync = () => {
    void queues.syncTrigger
      .add(
        'gmail-scheduled-sync',
        { integration: 'gmail', scope: 'scheduled', triggeredBy: 'scheduler' },
        { removeOnComplete: 50 }
      )
      .catch((error) => {
        console.error('[integration-worker] failed to enqueue Gmail sync', error);
      });
  };

  const gmailSyncTimer =
    env.NODE_ENV === 'test' ? null : setInterval(scheduleGmailSync, env.GMAIL_SYNC_INTERVAL_MS);

  if (gmailSyncTimer && env.GMAIL_CLIENT_ID) {
    scheduleGmailSync();
  }

  const scheduleZohoSync = () => {
    void queues.syncTrigger
      .add(
        'zoho-scheduled-sync',
        { integration: 'zoho', scope: 'scheduled', triggeredBy: 'scheduler' },
        { removeOnComplete: 50 }
      )
      .catch((error) => {
        console.error('[integration-worker] failed to enqueue Zoho sync', error);
      });
  };

  const zohoSyncTimer =
    env.NODE_ENV === 'test' ? null : setInterval(scheduleZohoSync, env.ZOHO_SYNC_INTERVAL_MS);

  if (zohoSyncTimer && env.ZOHO_CLIENT_ID) {
    scheduleZohoSync();
  }

  const scheduleWhatsappSync = () => {
    void queues.syncTrigger
      .add(
        'whatsapp-scheduled-sync',
        { integration: 'whatsapp', scope: 'scheduled', triggeredBy: 'scheduler' },
        { removeOnComplete: 50 }
      )
      .catch((error) => {
        console.error('[integration-worker] failed to enqueue WhatsApp sync', error);
      });
  };

  const whatsappSyncTimer =
    env.NODE_ENV === 'test'
      ? null
      : setInterval(scheduleWhatsappSync, env.WHATSAPP_SYNC_INTERVAL_MS);

  if (whatsappSyncTimer) {
    scheduleWhatsappSync();
  }

  const scheduleLinkedInSync = () => {
    void queues.syncTrigger
      .add(
        'linkedin-scheduled-sync',
        { integration: 'linkedin', scope: 'scheduled', triggeredBy: 'scheduler' },
        { removeOnComplete: 50 }
      )
      .catch((error) => {
        console.error('[integration-worker] failed to enqueue LinkedIn sync', error);
      });
  };

  const linkedinSyncTimer =
    env.NODE_ENV === 'test' ? null : setInterval(scheduleLinkedInSync, env.LINKEDIN_SYNC_INTERVAL_MS);

  if (linkedinSyncTimer && env.LINKEDIN_CLIENT_ID) {
    scheduleLinkedInSync();
  }

  return {
    env,
    pool,
    queues,
    worker,
    server,
    hubspotSyncTimer,
    gmailSyncTimer,
    zohoSyncTimer,
    whatsappSyncTimer,
    linkedinSyncTimer,
    neo4j,
  };
}

export async function stopIntegrationWorker(runtime: IntegrationWorkerRuntime): Promise<void> {
  if (runtime.hubspotSyncTimer) {
    clearInterval(runtime.hubspotSyncTimer);
  }
  if (runtime.gmailSyncTimer) {
    clearInterval(runtime.gmailSyncTimer);
  }
  if (runtime.zohoSyncTimer) {
    clearInterval(runtime.zohoSyncTimer);
  }
  if (runtime.whatsappSyncTimer) {
    clearInterval(runtime.whatsappSyncTimer);
  }
  if (runtime.linkedinSyncTimer) {
    clearInterval(runtime.linkedinSyncTimer);
  }
  await closeNeo4j(runtime.neo4j);
  await new Promise<void>((resolve, reject) => {
    runtime.server.close((err) => (err ? reject(err) : resolve()));
  });
  await runtime.worker.close();
  await closeIntegrationQueues(runtime.queues);
  await closePostgresPool(runtime.pool);
}

async function main(): Promise<void> {
  const runtime = await startIntegrationWorker();

  const shutdown = async (signal: string) => {
    console.log(`[integration-worker] ${signal} received, shutting down`);
    await stopIntegrationWorker(runtime);
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error('[integration-worker] fatal startup error', err);
    process.exit(1);
  });
}
