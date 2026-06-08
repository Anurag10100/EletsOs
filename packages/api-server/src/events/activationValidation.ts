import type { EventDraftDetail } from './types.js';

export interface ActivationFieldError {
  field: 'title' | 'targetDate' | 'revenueTargets';
  message: string;
}

export interface ActivationValidationResult {
  valid: boolean;
  errors: ActivationFieldError[];
  revenueTargets: number[];
}

function parseRevenueTargets(context: Record<string, unknown>): number[] {
  const raw = context.revenueTargets;
  if (!Array.isArray(raw)) {
    const single = context.revenueTarget;
    if (typeof single === 'number' && single > 0) {
      return [single];
    }
    if (typeof single === 'string' && single.trim()) {
      const parsed = Number(single);
      return Number.isFinite(parsed) && parsed > 0 ? [parsed] : [];
    }
    return [];
  }

  return raw
    .map((value) => (typeof value === 'number' ? value : Number(value)))
    .filter((value) => Number.isFinite(value) && value > 0);
}

export function validateEventDraftActivation(draft: EventDraftDetail): ActivationValidationResult {
  const errors: ActivationFieldError[] = [];
  const revenueTargets = parseRevenueTargets(draft.context);

  if (!draft.title.trim()) {
    errors.push({ field: 'title', message: 'Event title is required.' });
  }
  if (!draft.targetDate) {
    errors.push({ field: 'targetDate', message: 'Target date is required before activation.' });
  }
  if (revenueTargets.length === 0) {
    errors.push({
      field: 'revenueTargets',
      message: 'At least one revenue target is required before activation.',
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    revenueTargets,
  };
}
