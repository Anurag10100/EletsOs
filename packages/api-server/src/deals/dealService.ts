import type pg from 'pg';
import type { ConnectionOptions } from 'bullmq';
import { publishDealSyncTrigger } from './dealSyncPublisher.js';
import {
  createDeal,
  findDealByIdempotencyKey,
  getDealById,
  listOpenConflictsForDeal,
  listPipelineDeals,
  resolveDealSyncConflict,
  updateDeal,
  type CreateDealInput,
  type UpdateDealInput,
} from './dealRepository.js';
import {
  recalculateEventForecast,
  type ForecastRecalcContext,
} from '../revenue/forecastService.js';
import type { DealRecord, DealStage, DealSyncConflict, PipelineFilters } from './types.js';

export interface CreateDealRequest {
  name: string;
  eventId: string;
  organizationId: string;
  stage: DealStage;
  amount?: number | null;
  ownerId: string;
  idempotencyKey?: string;
}

export async function createDealForUser(
  pool: pg.Pool,
  connectionOptions: ConnectionOptions,
  input: CreateDealRequest,
  triggeredBy: string,
  forecastContext: ForecastRecalcContext = {}
): Promise<DealRecord> {
  if (input.idempotencyKey) {
    const existing = await findDealByIdempotencyKey(pool, input.idempotencyKey);
    if (existing) {
      return existing;
    }
  }

  const deal = await createDeal(pool, input);
  await publishDealSyncTrigger(connectionOptions, {
    integration: 'hubspot',
    scope: `deal:${deal.id}`,
    triggeredBy,
    dealId: deal.id,
  });
  await recalculateEventForecast(pool, input.eventId, forecastContext);
  return deal;
}

export async function updateDealForUser(
  pool: pg.Pool,
  connectionOptions: ConnectionOptions,
  dealId: string,
  input: UpdateDealInput,
  triggeredBy: string,
  forecastContext: ForecastRecalcContext = {}
): Promise<DealRecord | null> {
  const updated = await updateDeal(pool, dealId, input);
  if (!updated) {
    return null;
  }

  await publishDealSyncTrigger(connectionOptions, {
    integration: 'hubspot',
    scope: `deal:${dealId}`,
    triggeredBy,
    dealId,
  });

  if (updated.eventId) {
    await recalculateEventForecast(pool, updated.eventId, forecastContext);
  }

  return updated;
}

export async function getPipeline(
  pool: pg.Pool,
  filters: PipelineFilters,
  staleDays: number
): Promise<DealRecord[]> {
  return listPipelineDeals(pool, filters, staleDays);
}

export async function resolveConflictForDeal(
  pool: pg.Pool,
  connectionOptions: ConnectionOptions,
  dealId: string,
  conflictId: string,
  choice: 'local' | 'remote',
  triggeredBy: string,
  forecastContext: ForecastRecalcContext = {}
): Promise<{ conflict: DealSyncConflict; deal: DealRecord | null } | null> {
  const conflicts = await listOpenConflictsForDeal(pool, dealId);
  const conflict = conflicts.find((item) => item.id === conflictId);
  if (!conflict) {
    return null;
  }

  const resolvedValue = choice === 'local' ? conflict.localValue : conflict.remoteValue;
  const resolved = await resolveDealSyncConflict(pool, conflictId, {
    resolvedValue,
    resolvedSource: choice,
  });
  if (!resolved) {
    return null;
  }

  const patch: UpdateDealInput = {};
  if (conflict.fieldName === 'name' && typeof resolvedValue === 'string') {
    patch.name = resolvedValue;
  }
  if (conflict.fieldName === 'stage' && typeof resolvedValue === 'string') {
    patch.stage = resolvedValue as DealStage;
  }
  if (conflict.fieldName === 'amount') {
    patch.amount =
      typeof resolvedValue === 'number'
        ? resolvedValue
        : resolvedValue === null
          ? null
          : Number(resolvedValue);
  }

  const deal = Object.keys(patch).length
    ? await updateDeal(pool, dealId, patch)
    : await getDealById(pool, dealId);

  if (deal) {
    await publishDealSyncTrigger(connectionOptions, {
      integration: 'hubspot',
      scope: `deal:${dealId}`,
      triggeredBy,
      dealId,
    });
    if (deal.eventId) {
      await recalculateEventForecast(pool, deal.eventId, forecastContext);
    }
  }

  return { conflict: resolved, deal };
}
