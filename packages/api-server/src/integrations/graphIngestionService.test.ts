import { describe, expect, it, vi } from 'vitest';
import { IngestionBatchTracker, processIntegrationDataMessage } from './graphIngestionService.js';
import type { GraphIngestionDependencies } from './graphIngestionService.js';

vi.mock('../graph/ingestionRepository.js', () => ({
  upsertPersonFromIntegration: vi.fn(async () => ({
    action: 'created',
    person: { id: 'person-1', name: 'Jane', email: 'jane@example.com', title: null, createdAt: '', updatedAt: '' },
  })),
  upsertOrganizationFromIntegration: vi.fn(async () => ({
    action: 'updated',
    organization: { id: 'org-1', name: 'Acme', website: null, sector: null, createdAt: '', updatedAt: '' },
  })),
  ingestRelationship: vi.fn(async () => ({ outcome: 'created', fromId: 'person-1' })),
}));

vi.mock('../graph/duplicateDetectionService.js', () => ({
  scanAndQueueDuplicatesForNode: vi.fn(async () => 1),
}));

vi.mock('./ingestionEventPublisher.js', () => ({
  publishPersonIngestionEvent: vi.fn(async () => undefined),
  publishOrganizationIngestionEvent: vi.fn(async () => undefined),
  publishRelationshipIngestionEvent: vi.fn(async () => undefined),
}));

vi.mock('./integrationSyncStateRepository.js', () => ({
  markIntegrationSyncSuccess: vi.fn(async () => undefined),
  markIntegrationSyncFailure: vi.fn(async () => undefined),
}));

vi.mock('../memory/memoryProcessingService.js', () => ({
  dispatchMemoryItemProcessing: vi.fn(async () => ({ jobId: 'job-1', taskType: 'ProcessMemoryItem' })),
}));

vi.mock('./linkedinProfileIngestionService.js', () => ({
  ingestLinkedInProfile: vi.fn(async () => ({ personId: 'person-1', action: 'updated' })),
}));

vi.mock('../opportunities/signalRepository.js', () => ({
  upsertSignals: vi.fn(async () => [{ id: 'sig-1', source: 'linkedin', externalId: 'post-1', title: 'Signal', vertical: null }]),
}));

vi.mock('../memory/memoryIngestionService.js', () => ({
  ingestEmailThread: vi.fn(async () => 'memory-email-1'),
  ingestMessageThread: vi.fn(async () => 'memory-message-1'),
  ingestFormSubmission: vi.fn(async () => 'memory-form-1'),
}));

describe('processIntegrationDataMessage', () => {
  const postgres = {
    query: vi.fn(async () => ({ rows: [] })),
  };

  const redis = {
    cache: { publish: vi.fn(async () => 1) },
  };

  const deps: GraphIngestionDependencies = {
    neo4j: {} as never,
    postgres: postgres as never,
    redis: redis as never,
    aiAgentServiceUrl: 'http://localhost:8000',
    batchTracker: new IngestionBatchTracker(),
  };

  it('processes contact records and marks sync success', async () => {
    const { markIntegrationSyncSuccess } = await import('./integrationSyncStateRepository.js');
    const { publishPersonIngestionEvent } = await import('./ingestionEventPublisher.js');
    const { scanAndQueueDuplicatesForNode } = await import('../graph/duplicateDetectionService.js');

    const outcome = await processIntegrationDataMessage(deps, {
      type: 'NormalizedContactRecord',
      integration: 'hubspot',
      name: 'Jane Doe',
      email: 'jane@example.com',
    });

    expect(outcome.messageType).toBe('NormalizedContactRecord');
    expect(markIntegrationSyncSuccess).toHaveBeenCalledWith(deps.postgres, 'hubspot');
    expect(publishPersonIngestionEvent).toHaveBeenCalled();
    expect(scanAndQueueDuplicatesForNode).toHaveBeenCalledWith(
      deps.neo4j,
      deps.postgres,
      'person',
      'person-1'
    );
  });

  it('ingests form submissions into organizational memory', async () => {
    const { ingestFormSubmission } = await import('../memory/memoryIngestionService.js');
    const { dispatchMemoryItemProcessing } = await import('../memory/memoryProcessingService.js');
    const { markIntegrationSyncSuccess } = await import('./integrationSyncStateRepository.js');

    const outcome = await processIntegrationDataMessage(deps, {
      type: 'NormalizedFormSubmission',
      integration: 'zoho',
      externalId: 'sub-1',
      formId: 'form-1',
      submittedAt: '2026-06-08T12:00:00Z',
      fields: { Name: 'Priya Sharma' },
      contactName: 'Priya Sharma',
    });

    expect(outcome.messageType).toBe('NormalizedFormSubmission');
    expect(ingestFormSubmission).toHaveBeenCalled();
    expect(dispatchMemoryItemProcessing).toHaveBeenCalledWith(
      { postgres: deps.postgres, aiAgentServiceUrl: deps.aiAgentServiceUrl },
      { memoryItemId: 'memory-form-1', userId: null }
    );
    expect(markIntegrationSyncSuccess).toHaveBeenCalledWith(deps.postgres, 'zoho');
  });

  it('defers duplicate scans until batch completion', async () => {
    const batchTracker = new IngestionBatchTracker();
    const { scanAndQueueDuplicatesForNode } = await import('../graph/duplicateDetectionService.js');
    vi.mocked(scanAndQueueDuplicatesForNode).mockClear();

    await processIntegrationDataMessage(
      { ...deps, batchTracker },
      {
        type: 'NormalizedContactRecord',
        integration: 'hubspot',
        batchId: 'batch-1',
        name: 'Jane Doe',
        email: 'jane@example.com',
      }
    );

    expect(scanAndQueueDuplicatesForNode).not.toHaveBeenCalled();

    await processIntegrationDataMessage(
      { ...deps, batchTracker },
      {
        type: 'IntegrationIngestionBatchComplete',
        integration: 'hubspot',
        batchId: 'batch-1',
      }
    );

    expect(scanAndQueueDuplicatesForNode).toHaveBeenCalledWith(
      deps.neo4j,
      deps.postgres,
      'person',
      'person-1'
    );
  });
});
