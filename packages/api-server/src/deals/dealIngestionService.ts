import type pg from 'pg';
import type { NormalizedDealRecord } from '../integrations/messages.js';
import {
  recalculateEventForecast,
  type ForecastRecalcContext,
} from '../revenue/forecastService.js';
import {
  applyHubspotDealUpdate,
  createDeal,
  createDealSyncConflict,
  findDealByHubspotId,
  findDealByIdempotencyKey,
  type CreateDealInput,
} from './dealRepository.js';
import { isDealStage, type DealStage } from './types.js';

function valuesConflict(local: unknown, remote: unknown): boolean {
  return JSON.stringify(local) !== JSON.stringify(remote);
}

export async function ingestNormalizedDealRecord(
  pool: pg.Pool,
  message: NormalizedDealRecord,
  defaultOwnerId: string | null,
  forecastContext: ForecastRecalcContext = {}
): Promise<{ dealId: string; action: 'created' | 'updated' | 'conflict' }> {
  if (!isDealStage(message.stage)) {
    throw new Error(`Unsupported deal stage: ${message.stage}`);
  }

  if (message.idempotencyKey) {
    const existing = await findDealByIdempotencyKey(pool, message.idempotencyKey);
    if (existing) {
      return { dealId: existing.id, action: 'updated' };
    }
  }

  const existingRow = message.externalId
    ? await findDealByHubspotId(pool, message.externalId)
    : null;

  if (!existingRow) {
    if (!message.eventId || !message.organizationId || !defaultOwnerId) {
      throw new Error('NormalizedDealRecord missing required linkage for new deal creation');
    }

    const input: CreateDealInput = {
      name: message.name,
      eventId: message.eventId,
      organizationId: message.organizationId,
      stage: message.stage,
      amount: message.amount ?? null,
      ownerId: defaultOwnerId,
      idempotencyKey: message.idempotencyKey ?? `hubspot:${message.externalId}`,
      hubspotDealId: message.externalId,
    };
    const created = await createDeal(pool, input);
    await applyHubspotDealUpdate(pool, created.id, {
      name: message.name,
      stage: message.stage,
      amount: message.amount ?? null,
      hubspotUpdatedAt: message.hubspotUpdatedAt,
    });
    if (message.eventId) {
      await recalculateEventForecast(pool, message.eventId, forecastContext);
    }
    return { dealId: created.id, action: 'created' };
  }

  const hasLocalChanges =
    existingRow.local_dirty &&
    (!existingRow.last_synced_at ||
      new Date(existingRow.updated_at) > new Date(existingRow.last_synced_at));

  const remotePatch = {
    name: message.name,
    stage: message.stage as DealStage,
    amount: message.amount ?? null,
    hubspotUpdatedAt: message.hubspotUpdatedAt,
  };

  if (hasLocalChanges) {
    let conflicted = false;
    if (valuesConflict(existingRow.name, message.name)) {
      await createDealSyncConflict(pool, {
        dealId: existingRow.id,
        fieldName: 'name',
        localValue: existingRow.name,
        remoteValue: message.name,
      });
      conflicted = true;
    }
    if (valuesConflict(existingRow.stage, message.stage)) {
      await createDealSyncConflict(pool, {
        dealId: existingRow.id,
        fieldName: 'stage',
        localValue: existingRow.stage,
        remoteValue: message.stage,
      });
      conflicted = true;
    }
    if (valuesConflict(existingRow.amount, message.amount ?? null)) {
      await createDealSyncConflict(pool, {
        dealId: existingRow.id,
        fieldName: 'amount',
        localValue: existingRow.amount,
        remoteValue: message.amount ?? null,
      });
      conflicted = true;
    }
    return { dealId: existingRow.id, action: conflicted ? 'conflict' : 'updated' };
  }

  await applyHubspotDealUpdate(pool, existingRow.id, remotePatch);
  if (existingRow.event_id) {
    await recalculateEventForecast(pool, existingRow.event_id, forecastContext);
  }
  return { dealId: existingRow.id, action: 'updated' };
}
