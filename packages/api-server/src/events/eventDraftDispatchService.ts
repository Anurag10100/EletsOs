export interface DispatchEventDraftJobInput {
  eventDraftId: string;
  userId: string;
  title: string;
  vertical: string;
  geographicFocus?: string | null;
  targetDate?: string | null;
  opportunityId?: string | null;
  context?: Record<string, unknown>;
}

export interface DispatchRegenerateSectionInput {
  eventDraftId: string;
  userId: string;
  section: string;
  title: string;
  vertical: string;
  context?: Record<string, unknown>;
}

export async function dispatchGenerateEventDraft(
  aiAgentServiceUrl: string,
  input: DispatchEventDraftJobInput
): Promise<{ jobId: string }> {
  const response = await fetch(`${aiAgentServiceUrl.replace(/\/$/, '')}/agent/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task_type: 'GenerateEventDraft',
      payload: {
        eventDraftId: input.eventDraftId,
        userId: input.userId,
        title: input.title,
        vertical: input.vertical,
        geographicFocus: input.geographicFocus ?? null,
        targetDate: input.targetDate ?? null,
        opportunityId: input.opportunityId ?? null,
        context: input.context ?? {},
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GenerateEventDraft dispatch failed (${response.status}): ${body}`);
  }

  const payload = (await response.json()) as { job_id: string };
  return { jobId: payload.job_id };
}

export async function dispatchRegenerateDraftSection(
  aiAgentServiceUrl: string,
  input: DispatchRegenerateSectionInput
): Promise<{ jobId: string }> {
  const response = await fetch(`${aiAgentServiceUrl.replace(/\/$/, '')}/agent/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task_type: 'RegenerateDraftSection',
      payload: {
        eventDraftId: input.eventDraftId,
        userId: input.userId,
        section: input.section,
        title: input.title,
        vertical: input.vertical,
        context: input.context ?? {},
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`RegenerateDraftSection dispatch failed (${response.status}): ${body}`);
  }

  const payload = (await response.json()) as { job_id: string };
  return { jobId: payload.job_id };
}
