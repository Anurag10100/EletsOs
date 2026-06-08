import { randomUUID } from 'node:crypto';
import type { Driver } from 'neo4j-driver';
import type pg from 'pg';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { IntegrationQueues } from '../infra/queues.js';
import {
  markIntegrationSyncFailure,
  markIntegrationSyncSuccess,
} from '../integrations/syncStateRepository.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import {
  fetchLinkedInProfileById,
  fetchLinkedInUserInfo,
  fetchOrganizationPosts,
} from './apiClient.js';
import { listKnownContactsForLinkedIn, listTrackedOrganizationsForLinkedIn } from './graphQueries.js';
import { mapLinkedInProfile, mapOrganizationPostToSignal } from './mappers.js';
import { getLinkedInAccessToken } from './oauth.js';
import { LinkedInRateLimiter } from './rateLimiter.js';

export interface LinkedInSyncDeps {
  env: IntegrationWorkerEnv;
  pool: pg.Pool;
  queues: IntegrationQueues;
  tokenRepository: OAuthTokenRepository;
  neo4j: Driver | null;
}

export async function runLinkedInScheduledSync(deps: LinkedInSyncDeps): Promise<void> {
  const accountRefs = await deps.tokenRepository.listAccountRefs('linkedin');
  if (accountRefs.length === 0) {
    return;
  }

  if (!deps.neo4j) {
    await markIntegrationSyncFailure(
      deps.pool,
      'linkedin',
      'Neo4j is not configured for LinkedIn contact/org sync targets'
    );
    return;
  }

  const batchId = randomUUID();
  const limiter = new LinkedInRateLimiter(deps.pool, deps.env.LINKEDIN_MIN_REQUEST_INTERVAL_MS);
  let published = 0;
  let requestBudget = deps.env.LINKEDIN_REQUEST_BUDGET_PER_SYNC;

  try {
    for (const accountRef of accountRefs) {
      const accessToken = await getLinkedInAccessToken(
        deps.env,
        deps.pool,
        deps.tokenRepository,
        accountRef
      );

      await limiter.schedule('userinfo', () => fetchLinkedInUserInfo(deps.env, accessToken));
      requestBudget -= 1;

      const contacts = await listKnownContactsForLinkedIn(
        deps.neo4j,
        deps.env.LINKEDIN_CONTACT_SYNC_LIMIT
      );

      for (const contact of contacts) {
        if (requestBudget <= 0) {
          break;
        }

        const profile = await limiter.schedule('profile', () =>
          contact.linkedinId
            ? fetchLinkedInProfileById(deps.env, accessToken, contact.linkedinId)
            : fetchLinkedInUserInfo(deps.env, accessToken)
        );
        requestBudget -= 1;

        const normalizedProfile = mapLinkedInProfile(contact, profile, batchId);
        await deps.queues.dataDelivery.add('NormalizedLinkedInProfile', normalizedProfile, {
          removeOnComplete: 200,
        });
        published += 1;
      }

      const organizations = await listTrackedOrganizationsForLinkedIn(
        deps.neo4j,
        deps.env.LINKEDIN_ORGANIZATION_SYNC_LIMIT
      );

      for (const organization of organizations) {
        if (requestBudget <= 0 || !organization.linkedinOrganizationId) {
          continue;
        }

        const posts = await limiter.schedule('organization_posts', () =>
          fetchOrganizationPosts(deps.env, accessToken, organization.linkedinOrganizationId!)
        );
        requestBudget -= 1;

        for (const post of posts) {
          const signal = mapOrganizationPostToSignal(organization, post, batchId);
          await deps.queues.dataDelivery.add('NormalizedMarketSignal', signal, {
            removeOnComplete: 200,
          });
          published += 1;
        }
      }
    }

    if (published > 0) {
      await deps.queues.dataDelivery.add(
        'IntegrationIngestionBatchComplete',
        {
          type: 'IntegrationIngestionBatchComplete',
          integration: 'linkedin',
          batchId,
          recordCount: published,
        },
        { removeOnComplete: 200 }
      );
    }

    await markIntegrationSyncSuccess(deps.pool, 'linkedin');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'LinkedIn sync failed';
    await markIntegrationSyncFailure(deps.pool, 'linkedin', message);
    throw error;
  }
}
