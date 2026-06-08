import type pg from 'pg';
import type { MemoryEntityType, MemoryItemLink } from './types.js';

interface LinkRow {
  id: string;
  memory_item_id: string;
  entity_id: string;
  entity_type: string;
  confirmed: boolean;
  created_at: string;
}

function mapLink(row: LinkRow, entityName: string | null = null): MemoryItemLink {
  return {
    id: row.id,
    entityId: row.entity_id,
    entityType: row.entity_type as MemoryEntityType,
    entityName,
    confirmed: row.confirmed,
    createdAt: row.created_at,
  };
}

export async function listLinksForMemoryItem(
  pool: pg.Pool,
  memoryItemId: string,
  entityNames: Map<string, string | null> = new Map()
): Promise<MemoryItemLink[]> {
  const result = await pool.query<LinkRow>(
    `SELECT id, memory_item_id, entity_id, entity_type, confirmed, created_at
     FROM memory_item_links
     WHERE memory_item_id = $1
     ORDER BY created_at`,
    [memoryItemId]
  );
  return result.rows.map((row) => mapLink(row, entityNames.get(row.entity_id) ?? null));
}

export async function listLinksForMemoryItems(
  pool: pg.Pool,
  memoryItemIds: string[]
): Promise<Map<string, MemoryItemLink[]>> {
  if (memoryItemIds.length === 0) {
    return new Map();
  }
  const result = await pool.query<LinkRow>(
    `SELECT id, memory_item_id, entity_id, entity_type, confirmed, created_at
     FROM memory_item_links
     WHERE memory_item_id = ANY($1::uuid[])
     ORDER BY created_at`,
    [memoryItemIds]
  );
  const grouped = new Map<string, MemoryItemLink[]>();
  for (const row of result.rows) {
    const links = grouped.get(row.memory_item_id) ?? [];
    links.push(mapLink(row));
    grouped.set(row.memory_item_id, links);
  }
  return grouped;
}

export async function addMemoryItemLink(
  pool: pg.Pool,
  input: {
    memoryItemId: string;
    entityId: string;
    entityType: MemoryEntityType;
    confirmed?: boolean;
  }
): Promise<MemoryItemLink> {
  const result = await pool.query<LinkRow>(
    `INSERT INTO memory_item_links (memory_item_id, entity_id, entity_type, confirmed)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (memory_item_id, entity_id) DO UPDATE SET
       entity_type = EXCLUDED.entity_type,
       confirmed = CASE
         WHEN memory_item_links.confirmed = true THEN true
         ELSE EXCLUDED.confirmed
       END
     RETURNING id, memory_item_id, entity_id, entity_type, confirmed, created_at`,
    [input.memoryItemId, input.entityId, input.entityType, input.confirmed ?? true]
  );
  return mapLink(result.rows[0]!);
}

export async function removeMemoryItemLink(
  pool: pg.Pool,
  memoryItemId: string,
  entityId: string
): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM memory_item_links
     WHERE memory_item_id = $1 AND entity_id = $2`,
    [memoryItemId, entityId]
  );
  return (result.rowCount ?? 0) > 0;
}

export async function confirmMemoryItemLink(
  pool: pg.Pool,
  memoryItemId: string,
  entityId: string
): Promise<MemoryItemLink | null> {
  const result = await pool.query<LinkRow>(
    `UPDATE memory_item_links
     SET confirmed = true
     WHERE memory_item_id = $1 AND entity_id = $2
     RETURNING id, memory_item_id, entity_id, entity_type, confirmed, created_at`,
    [memoryItemId, entityId]
  );
  const row = result.rows[0];
  return row ? mapLink(row) : null;
}

export async function listMemoryItemsForEntity(
  pool: pg.Pool,
  entityId: string
): Promise<Array<{ memoryItemId: string; title: string; contentType: string; confirmed: boolean }>> {
  const result = await pool.query<{
    memory_item_id: string;
    title: string;
    content_type: string;
    confirmed: boolean;
  }>(
    `SELECT l.memory_item_id, m.title, m.content_type, l.confirmed
     FROM memory_item_links l
     JOIN memory_items m ON m.id = l.memory_item_id
     WHERE l.entity_id = $1 AND l.confirmed = true
     ORDER BY m.created_at DESC`,
    [entityId]
  );
  return result.rows.map((row) => ({
    memoryItemId: row.memory_item_id,
    title: row.title,
    contentType: row.content_type,
    confirmed: row.confirmed,
  }));
}
