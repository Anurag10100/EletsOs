export interface DispatchBriefingInput {
  userId?: string | null;
  briefingType?: 'scheduled' | 'on_demand';
}

export async function dispatchGenerateExecutiveBriefing(
  aiAgentServiceUrl: string,
  input: DispatchBriefingInput = {}
): Promise<{ jobId: string }> {
  const response = await fetch(`${aiAgentServiceUrl.replace(/\/$/, '')}/agent/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task_type: 'GenerateExecutiveBriefing',
      payload: {
        userId: input.userId ?? null,
        briefingType: input.briefingType ?? 'on_demand',
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GenerateExecutiveBriefing dispatch failed (${response.status}): ${body}`);
  }

  const payload = (await response.json()) as { job_id: string };
  return { jobId: payload.job_id };
}

export async function dispatchGenerateStrategicRecommendations(
  aiAgentServiceUrl: string
): Promise<{ jobId: string }> {
  const response = await fetch(`${aiAgentServiceUrl.replace(/\/$/, '')}/agent/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task_type: 'GenerateStrategicRecommendations',
      payload: {},
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `GenerateStrategicRecommendations dispatch failed (${response.status}): ${body}`
    );
  }

  const payload = (await response.json()) as { job_id: string };
  return { jobId: payload.job_id };
}
