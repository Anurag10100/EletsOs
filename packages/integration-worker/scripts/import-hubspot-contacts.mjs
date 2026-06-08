import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379/0';
const LIMIT = Number(process.argv[2] ?? process.env.IMPORT_LIMIT ?? '0') || null;

function getHsToken() {
  const y = readFileSync(`${process.env.HOME}/.hscli/config.yml`, 'utf8');
  const m = y.match(/accessToken:\s*>-\s*\n\s*(\S+)/);
  if (!m) throw new Error('No HubSpot CLI access token found — run: hs account auth');
  return m[1];
}

async function hubspotFetch(path, accessToken) {
  const response = await fetch(`https://api.hubapi.com${path}`, {
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`HubSpot API ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

async function listContacts(accessToken, limit) {
  const properties = ['firstname', 'lastname', 'email', 'jobtitle', 'company', 'hs_lastmodifieddate'];
  const results = [];
  let after;

  do {
    const pageSize = limit ? Math.min(100, limit - results.length) : 100;
    if (pageSize <= 0) break;

    const params = new URLSearchParams({ limit: String(pageSize), properties: properties.join(',') });
    if (after) params.set('after', after);
    const payload = await hubspotFetch(`/crm/v3/objects/contacts?${params}`, accessToken);
    results.push(...(payload.results ?? []));
    after = payload.paging?.next?.after;
    if (limit && results.length >= limit) {
      return results.slice(0, limit);
    }
  } while (after);

  return results;
}

function mapContact(contact, batchId) {
  const first = contact.properties.firstname?.trim() ?? '';
  const last = contact.properties.lastname?.trim() ?? '';
  const name = `${first} ${last}`.trim() || contact.properties.email || `Contact ${contact.id}`;

  return {
    type: 'NormalizedContactRecord',
    integration: 'hubspot',
    batchId,
    externalId: contact.id,
    name,
    email: contact.properties.email ?? undefined,
    title: contact.properties.jobtitle ?? undefined,
    organizationName: contact.properties.company ?? undefined,
  };
}

async function main() {
  const batchId = randomUUID();
  const token = getHsToken();

  console.log(`Fetching HubSpot contacts${LIMIT ? ` (limit ${LIMIT})` : ''}...`);
  const contacts = await listContacts(token, LIMIT);
  console.log(`Fetched ${contacts.length} contacts`);

  const queue = new Queue('integration-data', {
    connection: { url: REDIS_URL, maxRetriesPerRequest: null },
  });

  const CHUNK = 500;
  for (let i = 0; i < contacts.length; i += CHUNK) {
    const slice = contacts.slice(i, i + CHUNK);
    await queue.addBulk(
      slice.map((contact) => ({
        name: 'NormalizedContactRecord',
        data: mapContact(contact, batchId),
        opts: { removeOnComplete: 200 },
      }))
    );
  }

  await queue.add(
    'IntegrationIngestionBatchComplete',
    {
      type: 'IntegrationIngestionBatchComplete',
      integration: 'hubspot',
      batchId,
      recordCount: contacts.length,
    },
    { removeOnComplete: 200 }
  );

  await queue.close();
  console.log(`Enqueued ${contacts.length} contacts for Directory import`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
