import type pg from 'pg';

export type DuplicateEntityType = 'person' | 'organization';
export type DuplicateStatus = 'pending' | 'merged' | 'dismissed';

export interface DuplicateCandidateRow {
  id: string;
  entityType: DuplicateEntityType;
  nodeIdA: string;
  nodeIdB: string;
  matchScore: number | null;
  status: DuplicateStatus;
  createdAt: string;
  resolvedAt: string | null;
}

export function orderNodePair(idA: string, idB: string): [string, string] {
  return idA < idB ? [idA, idB] : [idB, idA];
}

function mapRow(row: Record<string, unknown>): DuplicateCandidateRow {
  return {
    id: String(row.id),
    entityType: row.entity_type as DuplicateEntityType,
    nodeIdA: String(row.node_id_a),
    nodeIdB: String(row.node_id_b),
    matchScore: row.match_score === null ? null : Number(row.match_score),
    status: row.status as DuplicateStatus,
    createdAt: String(row.created_at),
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
  };
}

export async function insertDuplicateCandidate(
  pool: pg.Pool,
  input: {
    entityType: DuplicateEntityType;
    nodeIdA: string;
    nodeIdB: string;
    matchScore?: number;
  }
): Promise<DuplicateCandidateRow | null> {
  const [nodeIdA, nodeIdB] = orderNodePair(input.nodeIdA, input.nodeIdB);
  if (nodeIdA === nodeIdB) {
    return null;
  }

  const result = await pool.query(
    `INSERT INTO duplicate_candidates (entity_type, node_id_a, node_id_b, match_score)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (entity_type, node_id_a, node_id_b) DO NOTHING
     RETURNING *`,
    [input.entityType, nodeIdA, nodeIdB, input.matchScore ?? null]
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function listPendingDuplicateCandidates(
  pool: pg.Pool
): Promise<DuplicateCandidateRow[]> {
  const result = await pool.query(
    `SELECT * FROM duplicate_candidates
     WHERE status = 'pending'
     ORDER BY created_at DESC`
  );
  return result.rows.map(mapRow);
}

export async function getDuplicateCandidateById(
  pool: pg.Pool,
  id: string
): Promise<DuplicateCandidateRow | null> {
  const result = await pool.query(`SELECT * FROM duplicate_candidates WHERE id = $1`, [id]);
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function markDuplicateCandidateMerged(pool: pg.Pool, id: string): Promise<void> {
  await pool.query(
    `UPDATE duplicate_candidates
     SET status = 'merged', resolved_at = now()
     WHERE id = $1`,
    [id]
  );
}

export async function markDuplicateCandidateDismissed(pool: pg.Pool, id: string): Promise<void> {
  await pool.query(
    `UPDATE duplicate_candidates
     SET status = 'dismissed', resolved_at = now()
     WHERE id = $1`,
    [id]
  );
}

export async function recordMergeHistory(
  pool: pg.Pool,
  input: {
    entityType: DuplicateEntityType;
    survivingNodeId: string;
    removedNodeId: string;
    performedBy: string;
  }
): Promise<void> {
  await pool.query(
    `INSERT INTO merge_history (entity_type, surviving_node_id, removed_node_id, performed_by)
     VALUES ($1, $2, $3, $4)`,
    [input.entityType, input.survivingNodeId, input.removedNodeId, input.performedBy]
  );
}
