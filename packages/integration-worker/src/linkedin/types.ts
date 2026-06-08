export interface LinkedInUserInfo {
  sub: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  email?: string;
}

export interface LinkedInOrganizationPost {
  id: string;
  author: string;
  commentary?: string;
  createdAt: string;
  lifecycleState?: string;
}

export interface GraphContactTarget {
  id: string;
  name: string;
  email: string | null;
  linkedinId: string | null;
}

export interface GraphOrganizationTarget {
  id: string;
  name: string;
  sector: string | null;
  linkedinOrganizationId: string | null;
}
