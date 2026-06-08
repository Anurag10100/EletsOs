import type pg from 'pg';
import { logLinkedInRateLimitEvent } from './rateLimitRepository.js';

interface EndpointBudget {
  minIntervalMs: number;
  lastRequestAt: number;
}

const budgets = new Map<string, EndpointBudget>();

export class LinkedInRateLimiter {
  constructor(
    private readonly pool: pg.Pool,
    private readonly minIntervalMs: number
  ) {}

  async schedule<T>(endpoint: string, operation: () => Promise<T>): Promise<T> {
    const budget = budgets.get(endpoint) ?? { minIntervalMs: this.minIntervalMs, lastRequestAt: 0 };
    const elapsed = Date.now() - budget.lastRequestAt;
    if (elapsed < budget.minIntervalMs) {
      const waitMs = budget.minIntervalMs - elapsed;
      await logLinkedInRateLimitEvent(
        this.pool,
        endpoint,
        'throttled',
        `Waiting ${waitMs}ms to respect LinkedIn rate limits`
      );
      await new Promise((resolve) => {
        setTimeout(resolve, waitMs);
      });
    }

    try {
      const result = await operation();
      budget.lastRequestAt = Date.now();
      budgets.set(endpoint, budget);
      await logLinkedInRateLimitEvent(this.pool, endpoint, 'success');
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'LinkedIn request failed';
      if (message.includes('429') || message.toLowerCase().includes('rate limit')) {
        await logLinkedInRateLimitEvent(this.pool, endpoint, 'throttled', message);
        await logLinkedInRateLimitEvent(this.pool, endpoint, 'retry', 'Backing off before retry');
        await new Promise((resolve) => {
          setTimeout(resolve, this.minIntervalMs * 2);
        });
        return this.schedule(endpoint, operation);
      }
      await logLinkedInRateLimitEvent(this.pool, endpoint, 'error', message);
      throw error;
    }
  }
}
