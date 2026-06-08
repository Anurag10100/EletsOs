import type pg from 'pg';
import {
  EVENT_DRAFT_SECTIONS,
  type EventDraftDetail,
  type EventDraftSection,
  type EventDraftSectionKey,
  type EventDraftStatus,
  type EventDraftSummary,
} from './types.js';

interface EventDraftRow {
  id: string;
  title: string;
  vertical: string | null;
  geographic_focus: string | null;
  target_date: string | null;
  context: Record<string, unknown>;
  source_opportunity_id: string | null;
  status: string;
  created_by: string | null;
  generation_error: string | null;
  market_analysis: EventDraftSection | null;
  programme_plan: EventDraftSection | null;
  stakeholder_map: EventDraftSection | null;
  commercial_plan: EventDraftSection | null;
  overview: EventDraftSection | null;
  created_at: string;
  updated_at: string;
}

function parseSection(raw: unknown): EventDraftSection | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const value = raw as Record<string, unknown>;
  if (typeof value.content !== 'string') {
    return null;
  }
  return {
    content: value.content,
    sources: Array.isArray(value.sources)
      ? value.sources.filter((item): item is string => typeof item === 'string')
      : [],
    manuallyEdited: value.manuallyEdited === true,
    generatedAt: typeof value.generatedAt === 'string' ? value.generatedAt : null,
  };
}

function mapSections(row: EventDraftRow): EventDraftDetail['sections'] {
  return {
    market_analysis: parseSection(row.market_analysis),
    programme_plan: parseSection(row.programme_plan),
    stakeholder_map: parseSection(row.stakeholder_map),
    commercial_plan: parseSection(row.commercial_plan),
    overview: parseSection(row.overview),
  };
}

function mapSummary(row: EventDraftRow): EventDraftSummary {
  return {
    id: row.id,
    title: row.title,
    vertical: row.vertical ?? '',
    geographicFocus: row.geographic_focus,
    targetDate: row.target_date,
    status: row.status as EventDraftStatus,
    sourceOpportunityId: row.source_opportunity_id,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDetail(row: EventDraftRow): EventDraftDetail {
  return {
    ...mapSummary(row),
    context: row.context ?? {},
    generationError: row.generation_error,
    sections: mapSections(row),
  };
}

const SELECT_COLUMNS = `
  id, title, vertical, geographic_focus, target_date, context, source_opportunity_id,
  status, created_by, generation_error,
  market_analysis, programme_plan, stakeholder_map, commercial_plan, overview,
  created_at, updated_at
`;

export interface CreateEventDraftInput {
  title: string;
  vertical: string;
  geographicFocus?: string | null;
  targetDate?: string | null;
  sourceOpportunityId?: string | null;
  createdBy?: string | null;
  context?: Record<string, unknown>;
  status?: EventDraftStatus;
}

export async function createEventDraft(
  pool: pg.Pool,
  input: CreateEventDraftInput
): Promise<EventDraftDetail> {
  const result = await pool.query<EventDraftRow>(
    `INSERT INTO event_drafts (
       title, vertical, geographic_focus, target_date, source_opportunity_id,
       created_by, context, status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${SELECT_COLUMNS}`,
    [
      input.title.trim(),
      input.vertical.trim(),
      input.geographicFocus ?? null,
      input.targetDate ?? null,
      input.sourceOpportunityId ?? null,
      input.createdBy ?? null,
      input.context ?? {},
      input.status ?? 'pending',
    ]
  );
  return mapDetail(result.rows[0]!);
}

export async function listEventDrafts(pool: pg.Pool): Promise<EventDraftSummary[]> {
  const result = await pool.query<EventDraftRow>(
    `SELECT ${SELECT_COLUMNS}
     FROM event_drafts
     WHERE status <> 'discarded'
     ORDER BY created_at DESC`
  );
  return result.rows.map(mapSummary);
}

export async function getEventDraftById(pool: pg.Pool, id: string): Promise<EventDraftDetail | null> {
  const result = await pool.query<EventDraftRow>(
    `SELECT ${SELECT_COLUMNS} FROM event_drafts WHERE id = $1`,
    [id]
  );
  const row = result.rows[0];
  return row ? mapDetail(row) : null;
}

export async function updateEventDraftSection(
  pool: pg.Pool,
  draftId: string,
  section: EventDraftSectionKey,
  sectionData: EventDraftSection
): Promise<EventDraftDetail | null> {
  const result = await pool.query<EventDraftRow>(
    `UPDATE event_drafts
     SET ${section} = $2::jsonb
     WHERE id = $1
     RETURNING ${SELECT_COLUMNS}`,
    [draftId, JSON.stringify(sectionData)]
  );
  const row = result.rows[0];
  return row ? mapDetail(row) : null;
}

export async function applyEventDraftSections(
  pool: pg.Pool,
  draftId: string,
  sections: Partial<Record<EventDraftSectionKey, EventDraftSection>>,
  status: EventDraftStatus = 'ready'
): Promise<EventDraftDetail | null> {
  const sets: string[] = ['status = $2', 'generation_error = NULL'];
  const params: unknown[] = [draftId, status];
  let index = 3;

  for (const key of EVENT_DRAFT_SECTIONS) {
    const section = sections[key];
    if (section) {
      sets.push(`${key} = $${index}::jsonb`);
      params.push(JSON.stringify(section));
      index += 1;
    }
  }

  const result = await pool.query<EventDraftRow>(
    `UPDATE event_drafts SET ${sets.join(', ')} WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
    params
  );
  const row = result.rows[0];
  return row ? mapDetail(row) : null;
}

export async function markEventDraftFailed(
  pool: pg.Pool,
  draftId: string,
  error: string
): Promise<EventDraftDetail | null> {
  const result = await pool.query<EventDraftRow>(
    `UPDATE event_drafts
     SET generation_error = $2
     WHERE id = $1
     RETURNING ${SELECT_COLUMNS}`,
    [draftId, error.slice(0, 2000)]
  );
  const row = result.rows[0];
  return row ? mapDetail(row) : null;
}

export async function updateEventDraftMetadata(
  pool: pg.Pool,
  draftId: string,
  input: {
    targetDate?: string | null;
    context?: Record<string, unknown>;
  }
): Promise<EventDraftDetail | null> {
  const sets: string[] = [];
  const params: unknown[] = [draftId];
  let index = 2;

  if (input.targetDate !== undefined) {
    sets.push(`target_date = $${index}`);
    params.push(input.targetDate);
    index += 1;
  }
  if (input.context !== undefined) {
    sets.push(`context = $${index}::jsonb`);
    params.push(JSON.stringify(input.context));
    index += 1;
  }

  if (sets.length === 0) {
    return getEventDraftById(pool, draftId);
  }

  const result = await pool.query<EventDraftRow>(
    `UPDATE event_drafts
     SET ${sets.join(', ')}
     WHERE id = $1 AND status IN ('pending', 'ready')
     RETURNING ${SELECT_COLUMNS}`,
    params
  );
  const row = result.rows[0];
  return row ? mapDetail(row) : null;
}

export async function markEventDraftActivated(
  client: pg.PoolClient,
  draftId: string
): Promise<EventDraftDetail | null> {
  const result = await client.query<EventDraftRow>(
    `UPDATE event_drafts
     SET status = 'activated'
     WHERE id = $1 AND status = 'ready'
     RETURNING ${SELECT_COLUMNS}`,
    [draftId]
  );
  const row = result.rows[0];
  return row ? mapDetail(row) : null;
}

export async function discardEventDraft(pool: pg.Pool, draftId: string): Promise<boolean> {
  const result = await pool.query(
    `UPDATE event_drafts SET status = 'discarded' WHERE id = $1 AND status IN ('pending', 'ready')`,
    [draftId]
  );
  return (result.rowCount ?? 0) > 0;
}
