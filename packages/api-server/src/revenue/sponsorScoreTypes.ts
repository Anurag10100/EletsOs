export type SponsorScoreConfidence = 'high' | 'low';

export interface SponsorScore {
  likelihood: number;
  budgetMin: number | null;
  budgetMax: number | null;
  timing: string;
  signals: string[];
  confidence: SponsorScoreConfidence;
  updatedAt: string | null;
}

export interface SponsorScoreResultPayload {
  resultType: 'SponsorScoreResult';
  jobId: string;
  organizationId: string;
  likelihood: number;
  budgetMin?: number | null;
  budgetMax?: number | null;
  timing: string;
  signals: string[];
  confidence: SponsorScoreConfidence;
}

export interface WarmIntroduction {
  contactId: string;
  contactName: string;
  prospectName: string;
  connectionKind: string;
  connectionSummary: string;
}
