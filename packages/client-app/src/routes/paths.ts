/** Central route paths. Feature work orders add entries here as pages ship. */
export const paths = {
  home: '/',
  login: '/login',
  directory: '/directory',
  entityProfile: '/directory/:entityType/:id',
  duplicates: '/duplicates',
  integrations: '/settings/integrations',
  library: '/library',
  ask: '/library/ask',
  opportunities: '/opportunities',
  signalSources: '/settings/signal-sources',
  eventDrafts: '/events/drafts',
  eventBrief: '/events/brief',
  pipeline: '/revenue/pipeline',
  forecast: '/revenue/forecast',
  portfolio: '/portfolio',
  portfolioResources: '/portfolio/resources',
  briefings: '/portfolio/briefings',
} as const;

export function accountIntelligencePath(orgId: string): string {
  return `/accounts/${orgId}`;
}

export function eventWorkspacePath(id: string): string {
  return `/events/${id}/workspace`;
}

export function eventDraftPath(id: string): string {
  return `/events/drafts/${id}`;
}

export function eventBriefPath(opportunityId?: string): string {
  return opportunityId ? `/events/brief?opportunityId=${opportunityId}` : '/events/brief';
}

export function memoryItemPath(id: string): string {
  return `/library/${id}`;
}

export function opportunityPath(id: string): string {
  return `/opportunities/${id}`;
}

export type AppPath = (typeof paths)[keyof typeof paths];
