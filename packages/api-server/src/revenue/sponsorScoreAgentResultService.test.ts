import { describe, expect, it, vi } from 'vitest';
import {
  applySponsorScoreAgentResult,
  parseSponsorScoreAgentResult,
} from './sponsorScoreAgentResultService.js';

describe('sponsorScoreAgentResultService', () => {
  it('parses SponsorScoreResult payloads', () => {
    const parsed = parseSponsorScoreAgentResult({
      resultType: 'SponsorScoreResult',
      jobId: 'job-1',
      organizationId: 'org-1',
      likelihood: 0.72,
      budgetMin: 100000,
      budgetMax: 250000,
      timing: 'Reach out before Q3 planning',
      signals: ['2 historical deals', 'Event sponsor'],
      confidence: 'high',
    });

    expect(parsed?.resultType).toBe('SponsorScoreResult');
    expect(parsed?.likelihood).toBe(0.72);
    expect(parsed?.confidence).toBe('high');
  });

  it('rejects invalid payloads', () => {
    expect(parseSponsorScoreAgentResult({ resultType: 'Other' })).toBeNull();
    expect(parseSponsorScoreAgentResult({ resultType: 'SponsorScoreResult' })).toBeNull();
  });

  it('persists sponsor scores on organization records', async () => {
    const neo4j = {
      session: vi.fn(() => ({
        run: vi.fn(async () => ({
          records: [
            {
              get: () => ({
                properties: {
                  sponsorScoreLikelihood: 0.72,
                  sponsorScoreBudgetMin: 100000,
                  sponsorScoreBudgetMax: 250000,
                  sponsorScoreTiming: 'Reach out before Q3 planning',
                  sponsorScoreSignals: JSON.stringify(['2 historical deals']),
                  sponsorScoreConfidence: 'high',
                  sponsorScoreUpdatedAt: '2026-06-08T00:00:00Z',
                },
              }),
            },
          ],
        })),
        close: vi.fn(async () => undefined),
      })),
    };

    const outcome = await applySponsorScoreAgentResult(neo4j as never, {
      resultType: 'SponsorScoreResult',
      jobId: 'job-1',
      organizationId: 'org-1',
      likelihood: 0.72,
      budgetMin: 100000,
      budgetMax: 250000,
      timing: 'Reach out before Q3 planning',
      signals: ['2 historical deals'],
      confidence: 'high',
    });

    expect(outcome.organizationId).toBe('org-1');
    expect(outcome.sponsorScore?.likelihood).toBe(0.72);
  });
});
