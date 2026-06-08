import type pg from 'pg';
import type {
  MemoryContentType,
  MemoryItemDetail,
  MemoryItemListFilters,
  MemoryItemSummary,
  MemoryProcessingStatus,
  PaginatedMemoryItems,
} from './types.js';
import { listLinksForMemoryItem, listLinksForMemoryItems } from './memoryItemLinkRepository.js';

interface MemoryItemRow {
  id: string;
  title: string;
  content: string | null;
  transcript: string | null;
  summary: string | null;
  source: string;
  source_external_id: string | null;
  content_type: string;
  content_at: string | null;
  file_path: string | null;
  processing_status: MemoryProcessingStatus;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

function parsePagination(pageRaw: unknown, pageSizeRaw: unknown): { page: number; pageSize: number; offset: number } {
  const page = Math.max(1, Number(pageRaw) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(pageSizeRaw) || 20));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function sortClause(sortBy: MemoryItemListFilters['sortBy']): string {
  switch (sortBy) {
    case 'content_type':
      return 'm.content_type ASC, m.created_at DESC';
    case 'content_date':
      return 'm.content_at DESC NULLS LAST, m.created_at DESC';
    case 'recent':
    default:
      return 'm.created_at DESC';
  }
}

function mapSummary(row: MemoryItemRow, links: MemoryItemSummary['links'] = []): MemoryItemSummary {
  return {
    id: row.id,
    title: row.title,
    contentType: row.content_type as MemoryContentType,
    source: row.source,
    contentAt: row.content_at,
    processingStatus: row.processing_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    links,
  };
}

function mapDetail(row: MemoryItemRow, links: MemoryItemDetail['links'] = []): MemoryItemDetail {
  return {
    ...mapSummary(row, links),
    content: row.content,
    transcript: row.transcript,
    summary: row.summary,
    sourceExternalId: row.source_external_id,
    filePath: row.file_path,
    uploadedBy: row.uploaded_by,
  };
}

export interface CreateMemoryItemInput {
  title: string;
  contentType: MemoryContentType;
  source?: string;
  sourceExternalId?: string | null;
  content?: string | null;
  transcript?: string | null;
  summary?: string | null;
  contentAt?: string | null;
  filePath?: string | null;
  uploadedBy?: string | null;
  processingStatus?: MemoryProcessingStatus;
}

export async function createMemoryItem(
  pool: pg.Pool,
  input: CreateMemoryItemInput
): Promise<MemoryItemDetail> {
  const result = await pool.query<MemoryItemRow>(
    `INSERT INTO memory_items (
       title, content_type, source, source_external_id, content, transcript, summary,
       content_at, file_path, uploaded_by, processing_status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id, title, content, transcript, summary, source, source_external_id,
               content_type, content_at, file_path, processing_status, uploaded_by,
               created_at, updated_at`,
    [
      input.title.trim(),
      input.contentType,
      input.source ?? 'upload',
      input.sourceExternalId ?? null,
      input.content ?? null,
      input.transcript ?? null,
      input.summary ?? null,
      input.contentAt ?? null,
      input.filePath ?? null,
      input.uploadedBy ?? null,
      input.processingStatus ?? 'pending',
    ]
  );
  return mapDetail(result.rows[0]!);
}

export async function upsertIntegrationMemoryItem(
  pool: pg.Pool,
  input: CreateMemoryItemInput & { source: string; sourceExternalId: string }
): Promise<MemoryItemDetail> {
  const result = await pool.query<MemoryItemRow>(
    `INSERT INTO memory_items (
       title, content_type, source, source_external_id, content, transcript, summary,
       content_at, processing_status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
     ON CONFLICT (source, source_external_id) DO UPDATE SET
       title = EXCLUDED.title,
       content = EXCLUDED.content,
       transcript = COALESCE(EXCLUDED.transcript, memory_items.transcript),
       content_at = COALESCE(EXCLUDED.content_at, memory_items.content_at),
       updated_at = now()
     RETURNING id, title, content, transcript, summary, source, source_external_id,
               content_type, content_at, file_path, processing_status, uploaded_by,
               created_at, updated_at`,
    [
      input.title.trim(),
      input.contentType,
      input.source,
      input.sourceExternalId,
      input.content ?? null,
      input.transcript ?? null,
      input.summary ?? null,
      input.contentAt ?? null,
    ]
  );
  return mapDetail(result.rows[0]!);
}

export async function getMemoryItemById(
  pool: pg.Pool,
  id: string
): Promise<MemoryItemDetail | null> {
  const result = await pool.query<MemoryItemRow>(
    `SELECT id, title, content, transcript, summary, source, source_external_id,
            content_type, content_at, file_path, processing_status, uploaded_by,
            created_at, updated_at
     FROM memory_items
     WHERE id = $1`,
    [id]
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  const links = await listLinksForMemoryItem(pool, id);
  return mapDetail(row, links);
}

export async function listMemoryItems(
  pool: pg.Pool,
  filters: MemoryItemListFilters
): Promise<PaginatedMemoryItems> {
  const { page, pageSize, offset } = parsePagination(filters.page, filters.pageSize);
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.q?.trim()) {
    params.push(filters.q.trim());
    conditions.push(
      `to_tsvector('english', coalesce(m.title, '') || ' ' || coalesce(m.content, '') || ' ' || coalesce(m.transcript, ''))
       @@ plainto_tsquery('english', $${params.length})`
    );
  }
  if (filters.contentType) {
    params.push(filters.contentType);
    conditions.push(`m.content_type = $${params.length}`);
  }
  if (filters.source?.trim()) {
    params.push(filters.source.trim());
    conditions.push(`m.source = $${params.length}`);
  }
  if (filters.entityId) {
    params.push(filters.entityId);
    conditions.push(
      `EXISTS (
         SELECT 1 FROM memory_item_links l
         WHERE l.memory_item_id = m.id AND l.entity_id = $${params.length}
       )`
    );
  }
  if (filters.dateFrom) {
    params.push(filters.dateFrom);
    conditions.push(`COALESCE(m.content_at, m.created_at) >= $${params.length}::timestamptz`);
  }
  if (filters.dateTo) {
    params.push(filters.dateTo);
    conditions.push(`COALESCE(m.content_at, m.created_at) <= $${params.length}::timestamptz`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await pool.query<{ total: string }>(
    `SELECT count(*)::text AS total FROM memory_items m ${where}`,
    params
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const listParams = [...params, pageSize, offset];
  const result = await pool.query<MemoryItemRow>(
    `SELECT m.id, m.title, m.content, m.transcript, m.summary, m.source, m.source_external_id,
            m.content_type, m.content_at, m.file_path, m.processing_status, m.uploaded_by,
            m.created_at, m.updated_at
     FROM memory_items m
     ${where}
     ORDER BY ${sortClause(filters.sortBy)}
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  const linksByItem = await listLinksForMemoryItems(
    pool,
    result.rows.map((row) => row.id)
  );

  return {
    items: result.rows.map((row) => mapSummary(row, linksByItem.get(row.id) ?? [])),
    total,
    page,
    pageSize,
  };
}

export async function deleteMemoryItem(pool: pg.Pool, id: string): Promise<boolean> {
  const result = await pool.query(`DELETE FROM memory_items WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}

export async function updateMemoryItemProcessing(
  pool: pg.Pool,
  id: string,
  input: {
    processingStatus: MemoryProcessingStatus;
    content?: string | null;
    transcript?: string | null;
    summary?: string | null;
  }
): Promise<MemoryItemDetail | null> {
  const result = await pool.query<MemoryItemRow>(
    `UPDATE memory_items
     SET processing_status = $2,
         content = COALESCE($3, content),
         transcript = COALESCE($4, transcript),
         summary = COALESCE($5, summary),
         updated_at = now()
     WHERE id = $1
     RETURNING id, title, content, transcript, summary, source, source_external_id,
               content_type, content_at, file_path, processing_status, uploaded_by,
               created_at, updated_at`,
    [id, input.processingStatus, input.content ?? null, input.transcript ?? null, input.summary ?? null]
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  const links = await listLinksForMemoryItem(pool, id);
  return mapDetail(row, links);
}

export async function setMemoryItemProcessingStatus(
  pool: pg.Pool,
  id: string,
  processingStatus: MemoryProcessingStatus
): Promise<void> {
  await pool.query(
    `UPDATE memory_items SET processing_status = $2, updated_at = now() WHERE id = $1`,
    [id, processingStatus]
  );
}
