import type pg from 'pg';
import type { EventDraftSectionKey } from '../events/types.js';
import { createMilestone, createTask } from './taskRepository.js';
import type { GeneratedTask, PlanSectionsInput, TaskGenerationResult } from './types.js';
import { TASK_SOURCE_SECTIONS } from './types.js';

const SECTION_MILESTONES: Record<
  Extract<EventDraftSectionKey, 'commercial_plan' | 'programme_plan' | 'stakeholder_map'>,
  { title: string; fallbackTasks: string[] }
> = {
  commercial_plan: {
    title: 'Commercial Execution',
    fallbackTasks: [
      'Finalize sponsorship packages',
      'Secure anchor sponsor commitment',
      'Close exhibitor pipeline to target',
    ],
  },
  programme_plan: {
    title: 'Programme Delivery',
    fallbackTasks: [
      'Confirm keynote speakers',
      'Build session agenda and run-of-show',
      'Lock venue logistics and production plan',
    ],
  },
  stakeholder_map: {
    title: 'Stakeholder Engagement',
    fallbackTasks: [
      'Outreach to priority sponsors',
      'Confirm speaker commitments',
      'Align partner organisations on deliverables',
    ],
  },
};

function extractTaskTitles(content: string, fallback: string[]): string[] {
  const lines = content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[-*•\d.]/.test(line))
    .map((line) => line.replace(/^[-*•\d.]+\s*/, '').trim())
    .filter((line) => line.length > 3);

  return lines.length > 0 ? lines.slice(0, 8) : fallback;
}

function offsetDate(eventDate: string | null, daysBefore: number): string | null {
  if (!eventDate) {
    return null;
  }
  const date = new Date(`${eventDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  date.setUTCDate(date.getUTCDate() - daysBefore);
  return date.toISOString().slice(0, 10);
}

const SECTION_LEAD_DAYS: Record<
  Extract<EventDraftSectionKey, 'commercial_plan' | 'programme_plan' | 'stakeholder_map'>,
  number
> = {
  commercial_plan: 120,
  programme_plan: 90,
  stakeholder_map: 75,
};

/** Seeds initial milestones and tasks from activated plan sections. */
export async function generateFromPlan(
  client: pg.PoolClient,
  eventId: string,
  planSections: PlanSectionsInput,
  eventDate: string | null
): Promise<TaskGenerationResult> {
  const tasks: GeneratedTask[] = [];
  let milestonesCreated = 0;

  for (const section of TASK_SOURCE_SECTIONS) {
    const config = SECTION_MILESTONES[section as keyof typeof SECTION_MILESTONES];
    const sectionContent = planSections[section as keyof PlanSectionsInput]?.content ?? '';
    const titles = extractTaskTitles(sectionContent, config.fallbackTasks);
    const milestoneDueDate = offsetDate(eventDate, SECTION_LEAD_DAYS[section as keyof typeof SECTION_LEAD_DAYS]);

    const milestoneId = await createMilestone(client, {
      eventId,
      title: config.title,
      dueDate: milestoneDueDate,
    });
    milestonesCreated += 1;

    for (const [index, title] of titles.entries()) {
      const taskDueDate = offsetDate(eventDate, SECTION_LEAD_DAYS[section as keyof typeof SECTION_LEAD_DAYS] - index * 7);
      const taskId = await createTask(client, {
        eventId,
        milestoneId,
        title,
        dueDate: taskDueDate,
        generatedBySystem: true,
      });
      tasks.push({
        id: taskId,
        title,
        description: null,
        milestoneId,
        milestoneTitle: config.title,
        dueDate: taskDueDate,
        status: 'todo',
        generatedBySystem: true,
      });
    }
  }

  return { eventId, tasks, milestonesCreated };
}
