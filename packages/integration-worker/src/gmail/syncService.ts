import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { IntegrationQueues } from '../infra/queues.js';
import {
  markIntegrationSyncFailure,
  markIntegrationSyncSuccess,
} from '../integrations/syncStateRepository.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import { getGmailThread, listGmailThreads } from './apiClient.js';
import { mapGmailThread } from './mappers.js';
import { getGmailAccessToken } from './oauth.js';

export interface GmailSyncDeps {
  env: IntegrationWorkerEnv;
  pool: pg.Pool;
  queues: IntegrationQueues;
  tokenRepository: OAuthTokenRepository;
}

const DEFAULT_LOOKBACK_SECONDS = 7 * 24 * 60 * 60;

async function readSyncCursor(pool: pg.Pool): Promise<number> {
  const result = await pool.query<{ cursor: string | null }>(
    `SELECT cursor FROM integration_sync_state WHERE integration = 'gmail'`
  );
  const cursor = result.rows[0]?.cursor;
  if (!cursor) {
    return Math.floor(Date.now() / 1000) - DEFAULT_LOOKBACK_SECONDS;
  }
  const parsed = Number(cursor);
  return Number.isFinite(parsed) ? parsed : Math.floor(Date.now() / 1000) - DEFAULT_LOOKBACK_SECONDS;
}

export async function runGmailScheduledSync(deps: GmailSyncDeps): Promise<void> {
  const accountRefs = await deps.tokenRepository.listAccountRefs('gmail');
  if (accountRefs.length === 0) {
    return;
  }

  const afterEpoch = await readSyncCursor(deps.pool);
  const batchId = randomUUID();
  let latestEpoch = afterEpoch;
  let published = 0;

  try {
    for (const accountRef of accountRefs) {
      const accessToken = await getGmailAccessToken(
        deps.env,
        deps.pool,
        deps.tokenRepository,
        accountRef
      );

      let pageToken: string | undefined;
      let requests = 0;
      const requestBudget = deps.env.GMAIL_REQUEST_BUDGET_PER_SYNC;

      do {
        const listing = await listGmailThreads(accessToken, afterEpoch, pageToken);
        requests += 1;

        for (const threadRef of listing.threads ?? []) {
          if (requests >= requestBudget) {
            break;
          }
          const thread = await getGmailThread(accessToken, threadRef.id);
          requests += 1;

          const normalized = mapGmailThread(thread, batchId);
          if (!normalized) {
            continue;
          }

          if (normalized.sentAt) {
            const epoch = Math.floor(new Date(normalized.sentAt).getTime() / 1000);
            if (epoch > latestEpoch) {
              latestEpoch = epoch;
            }
          }

          await deps.queues.dataDelivery.add('NormalizedEmailThread', normalized, {
            removeOnComplete: 200,
          });
          published += 1;

          await new Promise((resolve) => {
            setTimeout(resolve, 50);
          });
        }

        pageToken = listing.nextPageToken;
      } while (pageToken && requests < requestBudget);
    }

    if (published > 0) {
      await deps.queues.dataDelivery.add(
        'IntegrationIngestionBatchComplete',
        {
          type: 'IntegrationIngestionBatchComplete',
          integration: 'gmail',
          batchId,
          recordCount: published,
        },
        { removeOnComplete: 200 }
      );
    }

    await markIntegrationSyncSuccess(deps.pool, 'gmail', String(latestEpoch));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gmail sync failed';
    await markIntegrationSyncFailure(deps.pool, 'gmail', message);
    throw error;
  }
}
