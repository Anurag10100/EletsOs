import type pg from 'pg';

/** Returns true when adding `dependsOnTaskId` as a blocker for `taskId` would create a cycle. */
export async function wouldCreateCircularDependency(
  pool: pg.Pool,
  taskId: string,
  dependsOnTaskId: string
): Promise<boolean> {
  if (taskId === dependsOnTaskId) {
    return true;
  }

  const visited = new Set<string>();
  const queue = [dependsOnTaskId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === taskId) {
      return true;
    }
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);

    const result = await pool.query<{ depends_on_task_id: string }>(
      `SELECT depends_on_task_id
       FROM task_dependencies
       WHERE task_id = $1`,
      [current]
    );

    for (const row of result.rows) {
      queue.push(row.depends_on_task_id);
    }
  }

  return false;
}
