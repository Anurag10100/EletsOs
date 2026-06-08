import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { IntegrationQueues } from '../infra/queues.js';
import { mapWhatsappMessage } from './mappers.js';
import { bufferWhatsappMessage, markWhatsappMessagePublished } from './messageBufferRepository.js';
import type { WhatsappWebhookPayload } from './types.js';

export async function processWhatsappWebhook(
  deps: { pool: pg.Pool; queues: IntegrationQueues },
  payload: WhatsappWebhookPayload
): Promise<number> {
  const batchId = randomUUID();
  let published = 0;

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== 'messages') {
        continue;
      }

      const value = change.value;
      const phoneNumberId = value?.metadata?.phone_number_id;
      const messages = value?.messages ?? [];
      if (!phoneNumberId || messages.length === 0) {
        continue;
      }

      for (const message of messages) {
        const normalized = mapWhatsappMessage(message, phoneNumberId, value?.contacts, batchId);
        const contactName =
          normalized.participants?.[0]?.name && normalized.participants[0].name !== message.from
            ? normalized.participants[0].name
            : null;

        const inserted = await bufferWhatsappMessage(deps.pool, {
          messageId: message.id,
          phoneNumberId,
          waId: message.from,
          messageType: message.type,
          bodyText: normalized.messages?.[0]?.body ?? null,
          contactName,
          sentAt: normalized.sentAt ?? new Date().toISOString(),
        });

        if (!inserted) {
          continue;
        }

        await deps.queues.dataDelivery.add('NormalizedMessageThread', normalized, {
          removeOnComplete: 200,
        });
        await markWhatsappMessagePublished(deps.pool, message.id);
        published += 1;
      }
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

  return published;
}
