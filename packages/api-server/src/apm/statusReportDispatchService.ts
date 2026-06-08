export interface DispatchStatusReportInput {
  eventId: string;
  userId: string;
}

export async function dispatchGenerateStatusReport(
  aiAgentServiceUrl: string,
  input: DispatchStatusReportInput
): Promise<{ jobId: string }> {
  const response = await fetch(`${aiAgentServiceUrl.replace(/\/$/, '')}/agent/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task_type: 'GenerateStatusReport',
      payload: {
        eventId: input.eventId,
        userId: input.userId,
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GenerateStatusReport dispatch failed (${response.status}): ${body}`);
  }

  const payload = (await response.json()) as { job_id: string };
  return { jobId: payload.job_id };
}
