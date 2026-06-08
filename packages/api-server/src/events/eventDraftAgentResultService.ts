import type { Redis } from 'ioredis';
import type pg from 'pg';
import { publishNotification } from '../notifications/notificationService.js';
import {
  applyEventDraftSections,
  getEventDraftById,
  markEventDraftFailed,
  updateEventDraftSection,
} from './eventDraftRepository.js';
import {
  type EventDraftSection,
  type EventDraftSectionKey,
  isEventDraftSectionKey,
} from './types.js';

export interface EventDraftSectionsReadyResult {
  resultType: 'EventDraftSectionsReady';
  jobId: string;
  eventDraftId: string;
  userId: string;
  status: 'ready' | 'failed';
  error?: string;
  sections?: Partial<Record<EventDraftSectionKey, EventDraftSection>>;
}

export interface DraftSectionRegeneratedResult {
  resultType: 'DraftSectionRegenerated';
  jobId: string;
  eventDraftId: string;
  userId: string;
  section: EventDraftSectionKey;
  sectionData: EventDraftSection;
  status: 'ready' | 'failed';
  error?: string;
}

export type EventDraftAgentJobResult = EventDraftSectionsReadyResult | DraftSectionRegeneratedResult;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseSection(raw: unknown): EventDraftSection | null {
  if (!isObject(raw) || typeof raw.content !== 'string') {
    return null;
  }
  return {
    content: raw.content,
    sources: Array.isArray(raw.sources)
      ? raw.sources.filter((item): item is string => typeof item === 'string')
      : [],
    manuallyEdited: false,
    generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : new Date().toISOString(),
  };
}

function parseSections(raw: unknown): Partial<Record<EventDraftSectionKey, EventDraftSection>> {
  if (!isObject(raw)) {
    return {};
  }
  const sections: Partial<Record<EventDraftSectionKey, EventDraftSection>> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (isEventDraftSectionKey(key)) {
      const parsed = parseSection(value);
      if (parsed) {
        sections[key] = parsed;
      }
    }
  }
  return sections;
}

export function parseEventDraftAgentResult(body: unknown): EventDraftAgentJobResult | null {
  if (!isObject(body) || typeof body.resultType !== 'string' || typeof body.eventDraftId !== 'string') {
    return null;
  }

  const userId = typeof body.userId === 'string' ? body.userId : '';
  const status = body.status === 'failed' ? 'failed' : 'ready';

  if (body.resultType === 'EventDraftSectionsReady') {
    return {
      resultType: 'EventDraftSectionsReady',
      jobId: typeof body.jobId === 'string' ? body.jobId : 'unknown',
      eventDraftId: body.eventDraftId,
      userId,
      status,
      error: typeof body.error === 'string' ? body.error : undefined,
      sections: parseSections(body.sections),
    };
  }

  const sectionKey = typeof body.section === 'string' ? body.section : '';
  if (body.resultType === 'DraftSectionRegenerated' && isEventDraftSectionKey(sectionKey)) {
    const sectionData = parseSection(body.sectionData);
    if (!sectionData) {
      return null;
    }
    return {
      resultType: 'DraftSectionRegenerated',
      jobId: typeof body.jobId === 'string' ? body.jobId : 'unknown',
      eventDraftId: body.eventDraftId,
      userId,
      section: sectionKey,
      sectionData,
      status,
      error: typeof body.error === 'string' ? body.error : undefined,
    };
  }

  return null;
}

export async function applyEventDraftAgentResult(
  pool: pg.Pool,
  redisCache: Redis,
  result: EventDraftAgentJobResult
): Promise<Record<string, unknown>> {
  if (result.resultType === 'EventDraftSectionsReady') {
    if (result.status === 'failed') {
      await markEventDraftFailed(pool, result.eventDraftId, result.error ?? 'Draft generation failed');
      if (result.userId) {
        await publishNotification(pool, redisCache, {
          userId: result.userId,
          type: 'event_draft_failed',
          payload: {
            eventDraftId: result.eventDraftId,
            message: result.error ?? 'Event draft generation failed',
          },
        });
      }
      return { accepted: true, eventDraftId: result.eventDraftId, status: 'failed' };
    }

    const draft = await applyEventDraftSections(pool, result.eventDraftId, result.sections ?? {}, 'ready');
    if (result.userId) {
      await publishNotification(pool, redisCache, {
        userId: result.userId,
        type: 'event_draft_ready',
        payload: {
          eventDraftId: result.eventDraftId,
          title: draft?.title ?? 'Event draft',
          message: `Event draft ready: ${draft?.title ?? result.eventDraftId}`,
        },
      });
    }
    return { accepted: true, eventDraftId: result.eventDraftId, status: 'ready' };
  }

  if (result.status === 'failed') {
    await markEventDraftFailed(pool, result.eventDraftId, result.error ?? 'Section regeneration failed');
    return { accepted: true, eventDraftId: result.eventDraftId, status: 'failed' };
  }

  const existing = await getEventDraftById(pool, result.eventDraftId);
  const current = existing?.sections[result.section];
  if (current?.manuallyEdited) {
    return { accepted: false, eventDraftId: result.eventDraftId, reason: 'SECTION_MANUALLY_EDITED' };
  }

  await updateEventDraftSection(pool, result.eventDraftId, result.section, result.sectionData);
  if (result.userId) {
    await publishNotification(pool, redisCache, {
      userId: result.userId,
      type: 'event_draft_section_regenerated',
      payload: {
        eventDraftId: result.eventDraftId,
        section: result.section,
        message: `Regenerated ${result.section}`,
      },
    });
  }

  return { accepted: true, eventDraftId: result.eventDraftId, section: result.section };
}
