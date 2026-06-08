import { describe, expect, it } from 'vitest';
import { isFieldOverridden, mergeManualOverrides, parseManualOverrides } from '../graph/manualOverrides.js';

describe('manualOverrides helpers', () => {
  it('parses array and comma-separated overrides', () => {
    expect(parseManualOverrides(['name', 'email'])).toEqual(['name', 'email']);
    expect(parseManualOverrides('name, email')).toEqual(['name', 'email']);
  });

  it('merges override fields without duplicates', () => {
    expect(mergeManualOverrides(['name'], ['email', 'name'])).toEqual(['name', 'email']);
  });

  it('detects protected fields', () => {
    expect(isFieldOverridden(['email'], 'email')).toBe(true);
    expect(isFieldOverridden(['email'], 'name')).toBe(false);
  });
});
