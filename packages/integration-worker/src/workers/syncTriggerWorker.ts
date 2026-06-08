import type { Job } from 'bullmq';
import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { IntegrationQueues, IntegrationSyncTriggerPayload } from '../infra/queues.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import { runGmailScheduledSync } from '../gmail/syncService.js';
import { runHubspotScheduledSync } from '../hubspot/syncService.js';
import { runZohoScheduledSync } from '../zoho/syncService.js';
import { runWhatsappScheduledSync } from '../whatsapp/syncService.js';
import { runLinkedInScheduledSync } from '../linkedin/syncService.js';
import { writeBackDealToHubspot } from '../hubspot/writebackService.js';

export interface SyncTriggerProcessorDeps {
  env: IntegrationWorkerEnv;
  pool: pg.Pool;
  queues: IntegrationQueues;
  tokenRepository: OAuthTokenRepository;
  neo4j: Driver | null;
}

export function createSyncTriggerProcessor(deps: SyncTriggerProcessorDeps) {
  return async (job: Job<IntegrationSyncTriggerPayload>): Promise<void> => {
    const { integration, scope, triggeredBy, dealId } = job.data;
    console.log(
      `[integration-worker] sync trigger received: integration=${integration} scope=${scope ?? 'default'} triggeredBy=${triggeredBy ?? 'system'}`
    );

    if (integration === 'hubspot' && dealId) {
      await writeBackDealToHubspot(deps.env, deps.pool, deps.tokenRepository, dealId);
    } else if (integration === 'hubspot' && scope === 'scheduled') {
      await runHubspotScheduledSync(deps);
    } else if (integration === 'gmail' && scope === 'scheduled') {
      await runGmailScheduledSync(deps);
    } else if (integration === 'zoho' && scope === 'scheduled') {
      await runZohoScheduledSync(deps);
    } else if (integration === 'whatsapp' && scope === 'scheduled') {
      await runWhatsappScheduledSync(deps);
    } else if (integration === 'linkedin' && scope === 'scheduled') {
      await runLinkedInScheduledSync(deps);
    }

    await deps.queues.dataDelivery.add(
      'SyncTriggerAcknowledged',
      {
        type: 'SyncTriggerAcknowledged',
        integration,
        scope: scope ?? 'default',
        jobId: job.id,
        processedAt: new Date().toISOString(),
      },
      { removeOnComplete: 100 }
    );
  };
}
