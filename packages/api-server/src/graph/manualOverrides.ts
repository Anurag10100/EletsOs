/** Parses Neo4j manualOverrides property into a deduped string array. */
export function parseManualOverrides(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return [...new Set(raw.filter((item): item is string => typeof item === 'string'))];
  }
  if (typeof raw === 'string' && raw.trim()) {
    return [...new Set(raw.split(',').map((item) => item.trim()).filter(Boolean))];
  }
  return [];
}

export function mergeManualOverrides(existing: string[], fields: string[]): string[] {
  return [...new Set([...existing, ...fields])];
}

export function isFieldOverridden(overrides: string[], field: string): boolean {
  return overrides.includes(field);
}
