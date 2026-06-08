import type { Redis } from 'ioredis';
import type pg from 'pg';
import { runRiskDetectionForAllActiveEvents } from './riskDetectionService.js';

export interface RiskSchedulerHandle {
  stop: () => void;
}

export function startRiskDetectionScheduler(
  pool: pg.Pool,
  redisCache: Redis,
  intervalMs: number
): RiskSchedulerHandle {
  if (intervalMs <= 0) {
    return { stop: () => undefined };
  }

  const tick = () => {
    void runRiskDetectionForAllActiveEvents(pool, redisCache).catch((error) => {
      console.error('[risk-detection] scheduled run failed', error);
    });
  };

  const timer = setInterval(tick, intervalMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  return {
    stop: () => {
      clearInterval(timer);
    },
  };
}
