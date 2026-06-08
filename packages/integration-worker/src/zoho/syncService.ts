import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { IntegrationQueues } from '../infra/queues.js';
import {
  markIntegrationSyncFailure,
  markIntegrationSyncSuccess,
} from '../integrations/syncStateRepository.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import { listZohoFormSubmissions } from './apiClient.js';
import {
  listEnabledZohoFormConfigs,
  updateZohoFormSyncCursor,
  type ZohoFormSyncConfigRow,
} from './formConfigRepository.js';
import { isSubmissionAfterCursor, mapZohoSubmission, submissionCursor } from './mappers.js';
import { getZohoAccessToken } from './oauth.js';

export interface ZohoSyncDeps {
  env: IntegrationWorkerEnv;
  pool: pg.Pool;
  queues: IntegrationQueues;
  tokenRepository: OAuthTokenRepository;
}

const lastPollByForm = new Map<string, number>();

function isFormDue(config: ZohoFormSyncConfigRow, now: number): boolean {
  const lastPoll = lastPollByForm.get(config.formId) ?? 0;
  return now - lastPoll >= config.pollIntervalSeconds * 1000;
}

export async function runZohoScheduledSync(deps: ZohoSyncDeps): Promise<void> {
  const accountRefs = await deps.tokenRepository.listAccountRefs('zoho');
  if (accountRefs.length === 0) {
    return;
  }

  const configs = await listEnabledZohoFormConfigs(deps.pool);
  if (configs.length === 0) {
    return;
  }

  const batchId = randomUUID();
  const now = Date.now();
  let published = 0;
  let requestBudget = deps.env.ZOHO_REQUEST_BUDGET_PER_SYNC;

  try {
    for (const accountRef of accountRefs) {
      const accessToken = await getZohoAccessToken(
        deps.env,
        deps.pool,
        deps.tokenRepository,
        accountRef
      );

      for (const config of configs) {
        if (!isFormDue(config, now) || requestBudget <= 0) {
          continue;
        }

        lastPollByForm.set(config.formId, now);
        requestBudget -= 1;

        const submissions = await listZohoFormSubmissions(
          deps.env,
          accessToken,
          config.formId
        );
        requestBudget -= 1;

        let latestCursor = config.lastSyncedCursor;
        const newSubmissions = submissions
          .filter((submission) => isSubmissionAfterCursor(submission, config.lastSyncedCursor))
          .sort((a, b) => a.submission_id.localeCompare(b.submission_id));

        for (const submission of newSubmissions) {
          const mapped = mapZohoSubmission(
            submission,
            config.formId,
            config.formName,
            config.fieldMapping,
            batchId
          );

          await deps.queues.dataDelivery.add('NormalizedFormSubmission', mapped.submission, {
            removeOnComplete: 200,
          });
          published += 1;

          if (mapped.contact) {
            await deps.queues.dataDelivery.add('NormalizedContactRecord', mapped.contact, {
              removeOnComplete: 200,
            });
          }

          const cursor = submissionCursor(submission);
          if (!latestCursor || cursor > latestCursor) {
            latestCursor = cursor;
          }
        }

        if (latestCursor && latestCursor !== config.lastSyncedCursor) {
          await updateZohoFormSyncCursor(deps.pool, config.formId, latestCursor);
        }
      }
    }

    if (published > 0) {
      await deps.queues.dataDelivery.add(
        'IntegrationIngestionBatchComplete',
        {
          type: 'IntegrationIngestionBatchComplete',
          integration: 'zoho',
          batchId,
          recordCount: published,
        },
        { removeOnComplete: 200 }
      );
    }

    await markIntegrationSyncSuccess(deps.pool, 'zoho');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Zoho sync failed';
    await markIntegrationSyncFailure(deps.pool, 'zoho', message);
    throw error;
  }
}
