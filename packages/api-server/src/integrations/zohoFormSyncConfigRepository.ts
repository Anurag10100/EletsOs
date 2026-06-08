import type pg from 'pg';
import type { ZohoFormFieldMapping } from './messages.js';

export interface ZohoFormSyncConfig {
  id: string;
  formId: string;
  formName: string;
  enabled: boolean;
  pollIntervalSeconds: number;
  fieldMapping: ZohoFormFieldMapping;
  lastSyncedCursor: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ZohoFormSyncConfigRow {
  id: string;
  form_id: string;
  form_name: string;
  enabled: boolean;
  poll_interval_seconds: number;
  field_mapping: ZohoFormFieldMapping;
  last_synced_cursor: string | null;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapRow(row: ZohoFormSyncConfigRow): ZohoFormSyncConfig {
  return {
    id: row.id,
    formId: row.form_id,
    formName: row.form_name,
    enabled: row.enabled,
    pollIntervalSeconds: row.poll_interval_seconds,
    fieldMapping: row.field_mapping ?? {},
    lastSyncedCursor: row.last_synced_cursor,
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listZohoFormSyncConfigs(pool: pg.Pool): Promise<ZohoFormSyncConfig[]> {
  const result = await pool.query<ZohoFormSyncConfigRow>(
    `SELECT id, form_id, form_name, enabled, poll_interval_seconds, field_mapping,
            last_synced_cursor, last_synced_at, created_at, updated_at
     FROM zoho_form_sync_configs
     ORDER BY form_name ASC`
  );
  return result.rows.map(mapRow);
}

export async function upsertZohoFormSyncConfig(
  pool: pg.Pool,
  input: {
    formId: string;
    formName: string;
    enabled?: boolean;
    pollIntervalSeconds?: number;
    fieldMapping?: ZohoFormFieldMapping;
  }
): Promise<ZohoFormSyncConfig> {
  const result = await pool.query<ZohoFormSyncConfigRow>(
    `INSERT INTO zoho_form_sync_configs (
       form_id, form_name, enabled, poll_interval_seconds, field_mapping
     ) VALUES ($1, $2, COALESCE($3, true), COALESCE($4, 900), COALESCE($5::jsonb, '{}'::jsonb))
     ON CONFLICT (form_id) DO UPDATE SET
       form_name = EXCLUDED.form_name,
       enabled = COALESCE($3, zoho_form_sync_configs.enabled),
       poll_interval_seconds = COALESCE($4, zoho_form_sync_configs.poll_interval_seconds),
       field_mapping = COALESCE($5::jsonb, zoho_form_sync_configs.field_mapping)
     RETURNING id, form_id, form_name, enabled, poll_interval_seconds, field_mapping,
               last_synced_cursor, last_synced_at, created_at, updated_at`,
    [
      input.formId,
      input.formName,
      input.enabled ?? null,
      input.pollIntervalSeconds ?? null,
      input.fieldMapping ? JSON.stringify(input.fieldMapping) : null,
    ]
  );
  return mapRow(result.rows[0]!);
}

export async function deleteZohoFormSyncConfig(pool: pg.Pool, formId: string): Promise<boolean> {
  const result = await pool.query(`DELETE FROM zoho_form_sync_configs WHERE form_id = $1`, [
    formId,
  ]);
  return (result.rowCount ?? 0) > 0;
}
