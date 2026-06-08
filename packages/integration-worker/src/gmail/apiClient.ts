const MAX_RETRIES = 5;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function gmailFetch(
  path: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  let attempt = 0;
  while (attempt < MAX_RETRIES) {
    const response = await fetch(`https://gmail.googleapis.com/gmail/v1${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(init.headers ?? {}),
      },
    });

    if (response.status !== 429 && response.status !== 403) {
      return response;
    }

    const retryAfter = Number(response.headers.get('retry-after') ?? '1');
    await sleep(Math.max(retryAfter, 1) * 1000 * 2 ** attempt);
    attempt += 1;
  }

  throw new Error('Gmail API quota exceeded');
}

export interface GmailThreadListResponse {
  threads?: Array<{ id: string }>;
  nextPageToken?: string;
}

export interface GmailHeader {
  name?: string;
  value?: string;
}

export interface GmailMessagePart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailMessagePart[];
}

export interface GmailMessage {
  id?: string;
  internalDate?: string;
  payload?: {
    headers?: GmailHeader[];
    mimeType?: string;
    body?: { data?: string };
    parts?: GmailMessagePart[];
  };
}

export interface GmailThread {
  id: string;
  messages?: GmailMessage[];
}

export async function listGmailThreads(
  accessToken: string,
  afterEpochSeconds: number,
  pageToken?: string
): Promise<GmailThreadListResponse> {
  const params = new URLSearchParams({
    q: `after:${afterEpochSeconds}`,
    maxResults: '25',
  });
  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  const response = await gmailFetch(`/users/me/threads?${params.toString()}`, accessToken);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gmail thread list failed (${response.status}): ${text}`);
  }
  return (await response.json()) as GmailThreadListResponse;
}

export async function getGmailThread(accessToken: string, threadId: string): Promise<GmailThread> {
  const response = await gmailFetch(
    `/users/me/threads/${threadId}?format=full`,
    accessToken
  );
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gmail thread fetch failed (${response.status}): ${text}`);
  }
  return (await response.json()) as GmailThread;
}
