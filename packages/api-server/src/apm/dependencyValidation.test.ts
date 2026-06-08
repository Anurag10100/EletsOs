import { describe, expect, it, vi } from 'vitest';
import { wouldCreateCircularDependency } from './dependencyValidation.js';

describe('dependencyValidation', () => {
  it('detects direct self-dependency', async () => {
    const circular = await wouldCreateCircularDependency({} as never, 'task-1', 'task-1');
    expect(circular).toBe(true);
  });

  it('detects indirect circular dependencies', async () => {
    const postgres = {
      query: vi.fn(async (_sql: string, params: string[]) => {
        if (params[0] === 'task-2') {
          return { rows: [{ depends_on_task_id: 'task-3' }] };
        }
        if (params[0] === 'task-3') {
          return { rows: [{ depends_on_task_id: 'task-1' }] };
        }
        return { rows: [] };
      }),
    };

    const circular = await wouldCreateCircularDependency(
      postgres as never,
      'task-1',
      'task-2'
    );
    expect(circular).toBe(true);
  });
});
