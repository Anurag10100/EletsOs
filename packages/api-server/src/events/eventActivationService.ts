import type { Redis } from 'ioredis';
import type pg from 'pg';
import { generateFromPlan } from '../apm/taskGeneratorService.js';
import { publishNotification } from '../notifications/notificationService.js';
import { markOpportunityActivated } from '../opportunities/opportunityRepository.js';
import { publishOpportunityEvent } from '../opportunities/opportunityEventPublisher.js';
import { validateEventDraftActivation } from './activationValidation.js';
import { EVENT_ACTIVATED_CHANNEL, type EventActivatedMessage } from './channels.js';
import { createEventRecord, type EventRecord } from './eventRepository.js';
import { getEventDraftById, markEventDraftActivated } from './eventDraftRepository.js';
import type { EventDraftDetail } from './types.js';
import type { GeneratedTask } from '../apm/types.js';
import { publishWorkspaceEvent } from '../apm/workspaceEventPublisher.js';

export interface ActivateEventDraftResult {
  event: EventRecord;
  draft: EventDraftDetail;
  tasks: GeneratedTask[];
  milestonesCreated: number;
}

export class ActivationValidationError extends Error {
  readonly code = 'ACTIVATION_INCOMPLETE';
  readonly errors: ReturnType<typeof validateEventDraftActivation>['errors'];

  constructor(errors: ReturnType<typeof validateEventDraftActivation>['errors']) {
    super('Event draft is missing required activation fields.');
    this.name = 'ActivationValidationError';
    this.errors = errors;
  }
}

export async function activateEventDraft(
  pool: pg.Pool,
  redisCache: Redis,
  draftId: string,
  userId: string
): Promise<ActivateEventDraftResult> {
  const draft = await getEventDraftById(pool, draftId);
  if (!draft || draft.status === 'discarded' || draft.status === 'activated') {
    throw new Error('Event draft not found');
  }
  if (draft.status !== 'ready') {
    throw new Error('Event draft is not ready for activation');
  }

  const validation = validateEventDraftActivation(draft);
  if (!validation.valid) {
    throw new ActivationValidationError(validation.errors);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const event = await createEventRecord(client, {
      title: draft.title,
      vertical: draft.vertical,
      eventDate: draft.targetDate,
      revenueTarget: validation.revenueTargets[0] ?? null,
      sourceDraftId: draft.id,
      leadUserId: userId,
    });

    const generation = await generateFromPlan(
      client,
      event.id,
      {
        commercial_plan: draft.sections.commercial_plan,
        programme_plan: draft.sections.programme_plan,
        stakeholder_map: draft.sections.stakeholder_map,
      },
      draft.targetDate
    );

    const activatedDraft = await markEventDraftActivated(client, draft.id);
    if (!activatedDraft) {
      throw new Error('Failed to mark draft as activated');
    }

    if (draft.sourceOpportunityId) {
      await markOpportunityActivated(client, draft.sourceOpportunityId);
    }

    await client.query('COMMIT');

    await publishNotification(pool, redisCache, {
      userId,
      type: 'event_activated',
      payload: {
        title: draft.title,
        message: `${generation.tasks.length} execution tasks were created for ${draft.title}.`,
        eventId: event.id,
        eventDraftId: draft.id,
        taskCount: generation.tasks.length,
      },
    });

    const activatedMessage: EventActivatedMessage = {
      type: 'EventActivated',
      eventId: event.id,
      eventDraftId: draft.id,
      userId,
      at: new Date().toISOString(),
    };
    await redisCache.publish(EVENT_ACTIVATED_CHANNEL, JSON.stringify(activatedMessage));

    await publishWorkspaceEvent(redisCache, {
      type: 'TasksGenerated',
      eventId: event.id,
      taskCount: generation.tasks.length,
      milestonesCreated: generation.milestonesCreated,
      at: new Date().toISOString(),
    });

    if (draft.sourceOpportunityId) {
      await publishOpportunityEvent(redisCache, {
        type: 'OpportunityUpdated',
        opportunityId: draft.sourceOpportunityId,
      });
    }

    return {
      event,
      draft: activatedDraft,
      tasks: generation.tasks,
      milestonesCreated: generation.milestonesCreated,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
