const MAX_RETRIES = 5;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function hubspotFetch(
  path: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  let attempt = 0;
  while (attempt < MAX_RETRIES) {
    const response = await fetch(`https://api.hubapi.com${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });

    if (response.status !== 429) {
      return response;
    }

    const retryAfter = Number(response.headers.get('retry-after') ?? '1');
    await sleep(Math.max(retryAfter, 1) * 1000 * 2 ** attempt);
    attempt += 1;
  }

  throw new Error('HubSpot API rate limit exceeded');
}

export async function listHubspotObjects<T extends { id: string }>(
  path: string,
  accessToken: string,
  properties: string[]
): Promise<T[]> {
  const results: T[] = [];
  let after: string | undefined;

  do {
    const params = new URLSearchParams({
      limit: '100',
      properties: properties.join(','),
    });
    if (after) {
      params.set('after', after);
    }

    const response = await hubspotFetch(`${path}?${params.toString()}`, accessToken);
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`HubSpot list failed (${response.status}): ${text}`);
    }

    const payload = (await response.json()) as {
      results?: T[];
      paging?: { next?: { after?: string } };
    };
    results.push(...(payload.results ?? []));
    after = payload.paging?.next?.after;
  } while (after);

  return results;
}
