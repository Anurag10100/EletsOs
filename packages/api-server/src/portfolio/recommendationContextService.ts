import type pg from 'pg';

export async function getRecommendationContext(pool: pg.Pool) {
  const verticalPerformance = await pool.query<{
    vertical: string;
    event_count: string;
    avg_completion: string;
    total_weighted: string | null;
    total_target: string | null;
  }>(
    `SELECT e.vertical,
            count(DISTINCT e.id)::text AS event_count,
            coalesce(avg(
              CASE
                WHEN task_stats.tasks_total = 0 THEN 0
                ELSE (task_stats.tasks_done::numeric / task_stats.tasks_total) * 100
              END
            ), 0)::text AS avg_completion,
            sum(latest_forecast.weighted_amount)::text AS total_weighted,
            sum(e.revenue_target)::text AS total_target
     FROM events e
     LEFT JOIN LATERAL (
       SELECT count(t.id)::int AS tasks_total,
              count(t.id) FILTER (WHERE t.status = 'done')::int AS tasks_done
       FROM tasks t
       WHERE t.event_id = e.id
     ) task_stats ON true
     LEFT JOIN LATERAL (
       SELECT weighted_amount
       FROM revenue_forecasts
       WHERE event_id = e.id
       ORDER BY calculated_at DESC
       LIMIT 1
     ) latest_forecast ON true
     WHERE e.status = 'active' AND e.vertical IS NOT NULL
     GROUP BY e.vertical
     ORDER BY total_weighted DESC NULLS LAST`
  );

  const activePatterns = await pool.query<{ pattern_key: string }>(
    `SELECT pattern_key FROM recommendations WHERE status = 'active' AND pattern_key IS NOT NULL`
  );

  const recentOpportunities = await pool.query<{
    vertical: string | null;
    count: string;
  }>(
    `SELECT vertical, count(*)::text AS count
     FROM opportunities
     WHERE created_at >= now() - interval '30 days' AND status = 'active'
     GROUP BY vertical
     ORDER BY count DESC`
  );

  return {
    verticalPerformance: verticalPerformance.rows.map((row) => ({
      vertical: row.vertical,
      eventCount: Number(row.event_count),
      avgCompletionPercent: Number(row.avg_completion),
      totalWeightedForecast: row.total_weighted ? Number(row.total_weighted) : null,
      totalRevenueTarget: row.total_target ? Number(row.total_target) : null,
    })),
    activePatternKeys: activePatterns.rows
      .map((row) => row.pattern_key)
      .filter((key): key is string => Boolean(key)),
    recentOpportunitySignals: recentOpportunities.rows.map((row) => ({
      vertical: row.vertical,
      count: Number(row.count),
    })),
  };
}
