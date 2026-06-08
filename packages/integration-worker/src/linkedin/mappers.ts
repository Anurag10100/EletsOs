import type { GraphContactTarget, GraphOrganizationTarget, LinkedInOrganizationPost, LinkedInUserInfo } from './types.js';

export interface NormalizedLinkedInProfileMessage {
  type: 'NormalizedLinkedInProfile';
  integration: 'linkedin';
  batchId?: string;
  externalId: string;
  personId?: string;
  name: string;
  email?: string;
  headline?: string;
  organizationName?: string;
  profileUrl?: string;
  matchedEmail?: string;
}

export interface NormalizedMarketSignalMessage {
  type: 'NormalizedMarketSignal';
  integration: 'linkedin';
  batchId?: string;
  source: 'linkedin';
  externalId: string;
  title: string;
  body?: string;
  vertical?: string;
  observedAt: string;
  organizationName?: string;
  organizationId?: string;
}

export function mapLinkedInProfile(
  contact: GraphContactTarget,
  profile: LinkedInUserInfo,
  batchId?: string
): NormalizedLinkedInProfileMessage {
  const linkedinId = profile.sub || contact.linkedinId || contact.id;
  return {
    type: 'NormalizedLinkedInProfile',
    integration: 'linkedin',
    batchId,
    externalId: linkedinId,
    personId: contact.id,
    name: profile.name || contact.name,
    email: profile.email ?? contact.email ?? undefined,
    matchedEmail: contact.email ?? undefined,
    profileUrl: `https://www.linkedin.com/in/${linkedinId}`,
  };
}

export function mapOrganizationPostToSignal(
  organization: GraphOrganizationTarget,
  post: LinkedInOrganizationPost,
  batchId?: string
): NormalizedMarketSignalMessage {
  const title = post.commentary
    ? `${organization.name}: ${post.commentary.slice(0, 120)}`
    : `${organization.name} shared a LinkedIn update`;

  return {
    type: 'NormalizedMarketSignal',
    integration: 'linkedin',
    batchId,
    source: 'linkedin',
    externalId: post.id,
    title,
    body: post.commentary,
    vertical: organization.sector ?? undefined,
    observedAt: post.createdAt,
    organizationName: organization.name,
    organizationId: organization.id,
  };
}
