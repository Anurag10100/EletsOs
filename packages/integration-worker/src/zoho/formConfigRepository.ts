import type pg from 'pg';

export interface ZohoFormFieldMapping {
  contactName?: string;
  email?: string;
  organizationName?: string;
  eventAssociation?: string;
}

export interface ZohoFormSyncConfigRow {
  formId: string;
  formName: string;
  enabled: boolean;
  pollIntervalSeconds: number;
  fieldMapping: ZohoFormFieldMapping;
  lastSyncedCursor: string | null;
  lastSyncedAt: string | null;
}

interface DbRow {
  form_id: string;
  form_name: string;
  enabled: boolean;
  poll_interval_seconds: number;
  field_mapping: ZohoFormFieldMapping;
  last_synced_cursor: string | null;
  last_synced_at: string | null;
}

function mapRow(row: DbRow): ZohoFormSyncConfigRow {
  return {
    formId: row.form_id,
    formName: row.form_name,
    enabled: row.enabled,
    pollIntervalSeconds: row.poll_interval_seconds,
    fieldMapping: row.field_mapping ?? {},
    lastSyncedCursor: row.last_synced_cursor,
    lastSyncedAt: row.last_synced_at,
  };
}

export async function listEnabledZohoFormConfigs(
  pool: pg.Pool
): Promise<ZohoFormSyncConfigRow[]> {
  const result = await pool.query<DbRow>(
    `SELECT form_id, form_name, enabled, poll_interval_seconds, field_mapping,
            last_synced_cursor, last_synced_at
     FROM zoho_form_sync_configs
     WHERE enabled = true
     ORDER BY form_name ASC`
  );
  return result.rows.map(mapRow);
}

export async function updateZohoFormSyncCursor(
  pool: pg.Pool,
  formId: string,
  cursor: string
): Promise<void> {
  await pool.query(
    `UPDATE zoho_form_sync_configs
     SET last_synced_cursor = $2, last_synced_at = now()
     WHERE form_id = $1`,
    [formId, cursor]
  );
}
