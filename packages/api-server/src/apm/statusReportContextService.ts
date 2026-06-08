import type pg from 'pg';
import { getEventById } from '../events/eventRepository.js';
import { getEventWorkspaceView } from './workspaceService.js';
import type { StatusReportSummary } from './statusReportRepository.js';

export interface StatusReportContext {
  event: {
    id: string;
    title: string;
    vertical: string | null;
    eventDate: string | null;
    revenueTarget: string | null;
    status: string;
  };
  summary: StatusReportSummary;
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    dueDate: string | null;
    overdue: boolean;
    milestoneTitle: string | null;
    assigneeName: string | null;
  }>;
  milestones: Array<{
    id: string;
    title: string;
    status: string;
    dueDate: string | null;
    taskCount: number;
    completedCount: number;
  }>;
  riskFlags: Array<{
    id: string;
    severity: string;
    reason: string;
    taskId: string | null;
    milestoneId: string | null;
  }>;
  pipeline: {
    dealCount: number;
    openDealCount: number;
    weightedForecast: number | null;
    bestCaseForecast: number | null;
    totalOpenAmount: number;
  };
}

export async function getStatusReportContext(
  pool: pg.Pool,
  eventId: string
): Promise<StatusReportContext | null> {
  const event = await getEventById(pool, eventId);
  if (!event) {
    return null;
  }

  const workspace = await getEventWorkspaceView(pool, eventId);
  const tasksTotal = workspace.tasks.length;
  const tasksCompleted = workspace.tasks.filter((task) => task.status === 'done').length;
  const tasksOverdue = workspace.tasks.filter((task) => task.overdue).length;
  const completionPercent =
    tasksTotal === 0 ? 0 : Math.round((tasksCompleted / tasksTotal) * 100);

  const today = new Date().toISOString().slice(0, 10);
  const upcomingMilestones = workspace.milestones
    .filter((milestone) => milestone.dueDate && milestone.dueDate >= today)
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    .slice(0, 5)
    .map((milestone) => milestone.title);

  const dealsResult = await pool.query<{ stage: string; amount: string | null }>(
    `SELECT stage, amount FROM deals WHERE event_id = $1`,
    [eventId]
  );
  const openDeals = dealsResult.rows.filter((deal) => !['won', 'lost'].includes(deal.stage));
  const totalOpenAmount = openDeals.reduce(
    (sum, deal) => sum + (deal.amount ? Number(deal.amount) : 0),
    0
  );

  const forecastResult = await pool.query<{
    weighted_amount: string;
    best_case_amount: string;
  }>(
    `SELECT weighted_amount, best_case_amount
     FROM revenue_forecasts
     WHERE event_id = $1
     ORDER BY calculated_at DESC
     LIMIT 1`,
    [eventId]
  );
  const forecast = forecastResult.rows[0];

  const summary: StatusReportSummary = {
    completionPercent,
    tasksCompleted,
    tasksOverdue,
    tasksTotal,
    activeRiskFlags: workspace.riskFlags.length,
    upcomingMilestones,
    pipelineWeighted: forecast ? Number(forecast.weighted_amount) : null,
    pipelineDealCount: dealsResult.rows.length,
  };

  return {
    event: {
      id: event.id,
      title: event.title,
      vertical: event.vertical,
      eventDate: event.eventDate,
      revenueTarget: event.revenueTarget,
      status: event.status,
    },
    summary,
    tasks: workspace.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      dueDate: task.dueDate,
      overdue: task.overdue,
      milestoneTitle: task.milestoneTitle,
      assigneeName: task.assigneeName,
    })),
    milestones: workspace.milestones,
    riskFlags: workspace.riskFlags.map((flag) => ({
      id: flag.id,
      severity: flag.severity,
      reason: flag.reason,
      taskId: flag.taskId,
      milestoneId: flag.milestoneId,
    })),
    pipeline: {
      dealCount: dealsResult.rows.length,
      openDealCount: openDeals.length,
      weightedForecast: summary.pipelineWeighted,
      bestCaseForecast: forecast ? Number(forecast.best_case_amount) : null,
      totalOpenAmount,
    },
  };
}
