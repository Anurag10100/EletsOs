import { describe, expect, it, vi } from 'vitest';
import {
  applyOpportunityAgentResult,
  parseOpportunityAgentResult,
} from './opportunityAgentResultService.js';

describe('opportunityAgentResultService', () => {
  it('parses SignalBatchResult payloads', () => {
    const parsed = parseOpportunityAgentResult({
      resultType: 'SignalBatchResult',
      jobId: 'job-1',
      signals: [
        {
          source: 'news_api',
          externalId: 'news-1',
          title: 'Policy update',
          vertical: 'BFSI',
        },
      ],
      sources: [{ slug: 'news_api', healthy: true, signalCount: 1 }],
    });

    expect(parsed?.resultType).toBe('SignalBatchResult');
    if (parsed?.resultType === 'SignalBatchResult') {
      expect(parsed.signals).toHaveLength(1);
    }
  });

  it('applies SignalBatchResult and returns persisted signal ids', async () => {
    const postgres = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('INSERT INTO signals')) {
          return {
            rows: [
              {
                id: 'sig-uuid-1',
                source: 'news_api',
                external_id: 'news-1',
                title: 'Policy update',
                vertical: 'BFSI',
              },
            ],
          };
        }
        if (sql.includes('UPDATE signal_sources')) {
          return { rows: [] };
        }
        return { rows: [] };
      }),
    };

    const outcome = await applyOpportunityAgentResult(postgres as never, {} as never, {
      resultType: 'SignalBatchResult',
      jobId: 'job-1',
      signals: [
        {
          source: 'news_api',
          externalId: 'news-1',
          title: 'Policy update',
          vertical: 'BFSI',
        },
      ],
      sources: [{ slug: 'news_api', healthy: true, signalCount: 1 }],
    });

    expect(outcome.signalIds).toEqual(['sig-uuid-1']);
  });
});
