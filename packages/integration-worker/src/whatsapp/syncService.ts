import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { IntegrationWorkerEnv } from '../config/env.js';
import type { IntegrationQueues } from '../infra/queues.js';
import {
  markIntegrationSyncFailure,
  markIntegrationSyncSuccess,
} from '../integrations/syncStateRepository.js';
import type { OAuthTokenRepository } from '../oauth/tokenRepository.js';
import { verifyWhatsappPhoneNumber } from './apiClient.js';
import { WHATSAPP_CUSTOMER_SERVICE_WINDOW_HOURS } from './limitations.js';
import { mapWhatsappMessage } from './mappers.js';
import {
  listUnpublishedWhatsappMessages,
  markWhatsappMessagePublished,
} from './messageBufferRepository.js';
import type { WhatsappWebhookMessage } from './types.js';

export interface WhatsappSyncDeps {
  env: IntegrationWorkerEnv;
  pool: pg.Pool;
  queues: IntegrationQueues;
  tokenRepository: OAuthTokenRepository;
}

function bufferedToWebhookMessage(buffered: {
  messageId: string;
  waId: string;
  messageType: string;
  bodyText: string | null;
  sentAt: string;
}): WhatsappWebhookMessage {
  const timestamp = String(Math.floor(new Date(buffered.sentAt).getTime() / 1000));
  const base = {
    id: buffered.messageId,
    from: buffered.waId,
    timestamp,
    type: buffered.messageType,
  };

  if (buffered.messageType === 'text') {
    return { ...base, text: { body: buffered.bodyText ?? '' } };
  }

  return base;
}

export async function runWhatsappScheduledSync(deps: WhatsappSyncDeps): Promise<void> {
  const phoneNumberIds = await deps.tokenRepository.listAccountRefs('whatsapp');
  if (phoneNumberIds.length === 0) {
    return;
  }

  const batchId = randomUUID();
  const sinceIso = new Date(
    Date.now() - WHATSAPP_CUSTOMER_SERVICE_WINDOW_HOURS * 60 * 60 * 1000
  ).toISOString();
  let published = 0;

  try {
    for (const phoneNumberId of phoneNumberIds) {
      const token = await deps.tokenRepository.get('whatsapp', phoneNumberId);
      if (!token) {
        continue;
      }

      await verifyWhatsappPhoneNumber(deps.env, token.accessToken, phoneNumberId);

      const unpublished = await listUnpublishedWhatsappMessages(
        deps.pool,
        phoneNumberId,
        sinceIso
      );

      for (const buffered of unpublished) {
        const message = bufferedToWebhookMessage(buffered);
        const normalized = mapWhatsappMessage(
          message,
          phoneNumberId,
          buffered.contactName
            ? [{ wa_id: buffered.waId, profile: { name: buffered.contactName } }]
            : undefined,
          batchId
        );

        await deps.queues.dataDelivery.add('NormalizedMessageThread', normalized, {
          removeOnComplete: 200,
        });
        await markWhatsappMessagePublished(deps.pool, buffered.messageId);
        published += 1;
      }
    }

    if (published > 0) {
      await deps.queues.dataDelivery.add(
        'IntegrationIngestionBatchComplete',
        {
          type: 'IntegrationIngestionBatchComplete',
          integration: 'whatsapp',
          batchId,
          recordCount: published,
        },
        { removeOnComplete: 200 }
      );
    }

    await markIntegrationSyncSuccess(deps.pool, 'whatsapp');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'WhatsApp sync failed';
    await markIntegrationSyncFailure(deps.pool, 'whatsapp', message);
    throw error;
  }
}
