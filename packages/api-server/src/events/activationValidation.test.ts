import { describe, expect, it } from 'vitest';
import { validateEventDraftActivation } from './activationValidation.js';
import type { EventDraftDetail } from './types.js';

function readyDraft(overrides: Partial<EventDraftDetail> = {}): EventDraftDetail {
  return {
    id: 'draft-1',
    title: 'BFSI Forum',
    vertical: 'BFSI',
    geographicFocus: null,
    targetDate: '2026-09-15',
    status: 'ready',
    sourceOpportunityId: null,
    createdBy: 'user-1',
    createdAt: '2026-06-08T00:00:00Z',
    updatedAt: '2026-06-08T00:00:00Z',
    context: { revenueTargets: [500000] },
    generationError: null,
    sections: {
      market_analysis: null,
      programme_plan: null,
      stakeholder_map: null,
      commercial_plan: null,
      overview: null,
    },
    ...overrides,
  };
}

describe('validateEventDraftActivation', () => {
  it('accepts drafts with title, target date, and revenue target', () => {
    const result = validateEventDraftActivation(readyDraft());
    expect(result.valid).toBe(true);
    expect(result.revenueTargets).toEqual([500000]);
  });

  it('reports missing activation fields', () => {
    const result = validateEventDraftActivation(
      readyDraft({ targetDate: null, context: {} })
    );
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.field)).toEqual(['targetDate', 'revenueTargets']);
  });
});
