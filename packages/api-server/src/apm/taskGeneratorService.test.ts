import { describe, expect, it, vi } from 'vitest';
import { generateFromPlan } from './taskGeneratorService.js';

describe('taskGeneratorService', () => {
  it('creates milestones and tasks from plan sections', async () => {
    const queries: string[] = [];
    const client = {
      query: vi.fn(async (sql: string) => {
        queries.push(sql);
        if (sql.includes('INSERT INTO milestones')) {
          return { rows: [{ id: `milestone-${queries.length}` }] };
        }
        if (sql.includes('INSERT INTO tasks')) {
          return { rows: [{ id: `task-${queries.length}` }] };
        }
        return { rows: [] };
      }),
    };

    const result = await generateFromPlan(
      client as never,
      'event-1',
      {
        commercial_plan: { content: '- Secure anchor sponsor\n- Close exhibitor pipeline' },
        programme_plan: { content: 'Programme overview without bullets' },
        stakeholder_map: { content: '- Outreach to priority sponsors' },
      },
      '2026-09-15'
    );

    expect(result.milestonesCreated).toBe(3);
    expect(result.tasks.length).toBeGreaterThanOrEqual(6);
    expect(result.tasks[0]?.milestoneTitle).toBe('Commercial Execution');
  });
});
