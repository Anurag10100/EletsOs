import type pg from 'pg';
import {
  ACTIVE_PIPELINE_STAGES,
  type DealRecord,
  type DealStage,
  type DealSyncConflict,
  type PipelineFilters,
} from './types.js';

interface DealRow {
  id: string;
  name: string;
  event_id: string | null;
  event_title: string | null;
  organization_id: string | null;
  hubspot_deal_id: string | null;
  idempotency_key: string | null;
  stage: string;
  amount: string | null;
  owner_id: string | null;
  owner_name: string | null;
  last_activity_at: string;
  closed_at: string | null;
  hubspot_updated_at: string | null;
  last_synced_at: string | null;
  local_dirty: boolean;
  created_at: string;
  updated_at: string;
  has_open_conflict: boolean;
}

const DEAL_SELECT = `
  d.id,
  d.name,
  d.event_id,
  e.title AS event_title,
  d.organization_id,
  d.hubspot_deal_id,
  d.idempotency_key,
  d.stage,
  d.amount,
  d.owner_id,
  u.display_name AS owner_name,
  d.last_activity_at,
  d.closed_at,
  d.hubspot_updated_at,
  d.last_synced_at,
  d.local_dirty,
  d.created_at,
  d.updated_at,
  EXISTS (
    SELECT 1 FROM deal_sync_conflicts c
    WHERE c.deal_id = d.id AND c.status = 'open'
  ) AS has_open_conflict
`;

function mapDeal(row: DealRow, staleDays: number): DealRecord {
  const lastActivity = new Date(row.last_activity_at);
  const staleMs = staleDays * 24 * 60 * 60 * 1000;
  const stale = Date.now() - lastActivity.getTime() > staleMs && !['won', 'lost'].includes(row.stage);

  return {
    id: row.id,
    name: row.name,
    eventId: row.event_id,
    eventTitle: row.event_title,
    organizationId: row.organization_id,
    organizationName: null,
    hubspotDealId: row.hubspot_deal_id,
    stage: row.stage as DealStage,
    amount: row.amount,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    lastActivityAt: row.last_activity_at,
    closedAt: row.closed_at,
    stale,
    hasOpenConflict: row.has_open_conflict,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface CreateDealInput {
  name: string;
  eventId: string;
  organizationId: string;
  stage: DealStage;
  amount?: number | null;
  ownerId: string;
  idempotencyKey?: string | null;
  hubspotDealId?: string | null;
}

export async function findDealByIdempotencyKey(
  pool: pg.Pool,
  idempotencyKey: string
): Promise<DealRecord | null> {
  const result = await pool.query<DealRow>(
    `SELECT ${DEAL_SELECT}
     FROM deals d
     LEFT JOIN events e ON e.id = d.event_id
     LEFT JOIN users u ON u.id = d.owner_id
     WHERE d.idempotency_key = $1`,
    [idempotencyKey]
  );
  const row = result.rows[0];
  return row ? mapDeal(row, 14) : null;
}

export async function findDealByHubspotId(
  pool: pg.Pool,
  hubspotDealId: string
): Promise<DealRow | null> {
  const result = await pool.query<DealRow>(
    `SELECT ${DEAL_SELECT}
     FROM deals d
     LEFT JOIN events e ON e.id = d.event_id
     LEFT JOIN users u ON u.id = d.owner_id
     WHERE d.hubspot_deal_id = $1`,
    [hubspotDealId]
  );
  return result.rows[0] ?? null;
}

export async function getDealById(
  pool: pg.Pool,
  dealId: string,
  staleDays = 14
): Promise<DealRecord | null> {
  const result = await pool.query<DealRow>(
    `SELECT ${DEAL_SELECT}
     FROM deals d
     LEFT JOIN events e ON e.id = d.event_id
     LEFT JOIN users u ON u.id = d.owner_id
     WHERE d.id = $1`,
    [dealId]
  );
  const row = result.rows[0];
  return row ? mapDeal(row, staleDays) : null;
}

export async function createDeal(pool: pg.Pool, input: CreateDealInput): Promise<DealRecord> {
  const insert = await pool.query<{ id: string }>(
    `INSERT INTO deals (
       name, event_id, organization_id, stage, amount, owner_id,
       idempotency_key, hubspot_deal_id, last_activity_at, local_dirty
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now(), true)
     RETURNING id`,
    [
      input.name.trim(),
      input.eventId,
      input.organizationId,
      input.stage,
      input.amount ?? null,
      input.ownerId,
      input.idempotencyKey ?? null,
      input.hubspotDealId ?? null,
    ]
  );
  const deal = await getDealById(pool, insert.rows[0]!.id);
  return deal!;
}

export async function listDealsByOrganization(
  pool: pg.Pool,
  organizationId: string,
  staleDays = 14
): Promise<DealRecord[]> {
  const result = await pool.query<DealRow>(
    `SELECT ${DEAL_SELECT}
     FROM deals d
     LEFT JOIN events e ON e.id = d.event_id
     LEFT JOIN users u ON u.id = d.owner_id
     WHERE d.organization_id = $1
     ORDER BY d.updated_at DESC`,
    [organizationId]
  );
  return result.rows.map((row) => mapDeal(row, staleDays));
}

export async function listPipelineDeals(
  pool: pg.Pool,
  filters: PipelineFilters,
  staleDays = 14
): Promise<DealRecord[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  let index = 1;

  if (!filters.includeClosed) {
    conditions.push(`d.stage = ANY($${index}::deal_stage[])`);
    params.push(ACTIVE_PIPELINE_STAGES);
    index += 1;
  }
  if (filters.eventId) {
    conditions.push(`d.event_id = $${index}`);
    params.push(filters.eventId);
    index += 1;
  }
  if (filters.ownerId) {
    conditions.push(`d.owner_id = $${index}`);
    params.push(filters.ownerId);
    index += 1;
  }
  if (filters.stage) {
    conditions.push(`d.stage = $${index}::deal_stage`);
    params.push(filters.stage);
    index += 1;
  }
  if (filters.amountMin !== undefined) {
    conditions.push(`d.amount >= $${index}`);
    params.push(filters.amountMin);
    index += 1;
  }
  if (filters.amountMax !== undefined) {
    conditions.push(`d.amount <= $${index}`);
    params.push(filters.amountMax);
    index += 1;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query<DealRow>(
    `SELECT ${DEAL_SELECT}
     FROM deals d
     LEFT JOIN events e ON e.id = d.event_id
     LEFT JOIN users u ON u.id = d.owner_id
     ${where}
     ORDER BY d.stage, d.last_activity_at DESC`,
    params
  );
  return result.rows.map((row) => mapDeal(row, staleDays));
}

export interface UpdateDealInput {
  name?: string;
  stage?: DealStage;
  amount?: number | null;
  ownerId?: string;
  eventId?: string;
  organizationId?: string;
}

export async function updateDeal(
  pool: pg.Pool,
  dealId: string,
  input: UpdateDealInput
): Promise<DealRecord | null> {
  const sets: string[] = ['last_activity_at = now()', 'local_dirty = true', 'updated_at = now()'];
  const params: unknown[] = [dealId];
  let index = 2;

  if (input.name !== undefined) {
    sets.push(`name = $${index}`);
    params.push(input.name.trim());
    index += 1;
  }
  if (input.stage !== undefined) {
    sets.push(`stage = $${index}::deal_stage`);
    params.push(input.stage);
    index += 1;
    if (input.stage === 'won' || input.stage === 'lost') {
      sets.push('closed_at = now()');
    }
  }
  if (input.amount !== undefined) {
    sets.push(`amount = $${index}`);
    params.push(input.amount);
    index += 1;
  }
  if (input.ownerId !== undefined) {
    sets.push(`owner_id = $${index}`);
    params.push(input.ownerId);
    index += 1;
  }
  if (input.eventId !== undefined) {
    sets.push(`event_id = $${index}`);
    params.push(input.eventId);
    index += 1;
  }
  if (input.organizationId !== undefined) {
    sets.push(`organization_id = $${index}`);
    params.push(input.organizationId);
    index += 1;
  }

  await pool.query(`UPDATE deals SET ${sets.join(', ')} WHERE id = $1`, params);
  return getDealById(pool, dealId);
}

export async function applyHubspotDealUpdate(
  pool: pg.Pool,
  dealId: string,
  input: {
    name?: string;
    stage?: DealStage;
    amount?: number | null;
    hubspotUpdatedAt: string;
  }
): Promise<void> {
  const sets = [
    'last_synced_at = now()',
    'hubspot_updated_at = $2',
    'local_dirty = false',
    'last_activity_at = now()',
    'updated_at = now()',
  ];
  const params: unknown[] = [dealId, input.hubspotUpdatedAt];
  let index = 3;

  if (input.name !== undefined) {
    sets.push(`name = $${index}`);
    params.push(input.name);
    index += 1;
  }
  if (input.stage !== undefined) {
    sets.push(`stage = $${index}::deal_stage`);
    params.push(input.stage);
    index += 1;
    if (input.stage === 'won' || input.stage === 'lost') {
      sets.push('closed_at = now()');
    }
  }
  if (input.amount !== undefined) {
    sets.push(`amount = $${index}`);
    params.push(input.amount);
    index += 1;
  }

  await pool.query(`UPDATE deals SET ${sets.join(', ')} WHERE id = $1`, params);
}

export async function createDealSyncConflict(
  pool: pg.Pool,
  input: {
    dealId: string;
    fieldName: string;
    localValue: unknown;
    remoteValue: unknown;
  }
): Promise<void> {
  await pool.query(
    `INSERT INTO deal_sync_conflicts (deal_id, field_name, local_value, remote_value)
     VALUES ($1, $2, $3::jsonb, $4::jsonb)`,
    [
      input.dealId,
      input.fieldName,
      JSON.stringify(input.localValue),
      JSON.stringify(input.remoteValue),
    ]
  );
}

export async function listOpenConflictsForDeal(
  pool: pg.Pool,
  dealId: string
): Promise<DealSyncConflict[]> {
  const result = await pool.query<{
    id: string;
    deal_id: string;
    field_name: string;
    local_value: unknown;
    remote_value: unknown;
    status: string;
    resolved_value: unknown;
    resolved_source: string | null;
    resolved_at: string | null;
    created_at: string;
  }>(
    `SELECT id, deal_id, field_name, local_value, remote_value, status,
            resolved_value, resolved_source, resolved_at, created_at
     FROM deal_sync_conflicts
     WHERE deal_id = $1 AND status = 'open'
     ORDER BY created_at ASC`,
    [dealId]
  );

  return result.rows.map((row) => ({
    id: row.id,
    dealId: row.deal_id,
    fieldName: row.field_name,
    localValue: row.local_value,
    remoteValue: row.remote_value,
    status: row.status as 'open' | 'resolved',
    resolvedValue: row.resolved_value,
    resolvedSource: row.resolved_source as DealSyncConflict['resolvedSource'],
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
  }));
}

export async function resolveDealSyncConflict(
  pool: pg.Pool,
  conflictId: string,
  input: { resolvedValue: unknown; resolvedSource: 'local' | 'remote' | 'manual' }
): Promise<DealSyncConflict | null> {
  const result = await pool.query<{
    id: string;
    deal_id: string;
    field_name: string;
    local_value: unknown;
    remote_value: unknown;
    status: string;
    resolved_value: unknown;
    resolved_source: string | null;
    resolved_at: string | null;
    created_at: string;
  }>(
    `UPDATE deal_sync_conflicts
     SET status = 'resolved',
         resolved_value = $2::jsonb,
         resolved_source = $3,
         resolved_at = now()
     WHERE id = $1 AND status = 'open'
     RETURNING id, deal_id, field_name, local_value, remote_value, status,
               resolved_value, resolved_source, resolved_at, created_at`,
    [conflictId, JSON.stringify(input.resolvedValue), input.resolvedSource]
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    dealId: row.deal_id,
    fieldName: row.field_name,
    localValue: row.local_value,
    remoteValue: row.remote_value,
    status: 'resolved',
    resolvedValue: row.resolved_value,
    resolvedSource: input.resolvedSource,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
  };
}
