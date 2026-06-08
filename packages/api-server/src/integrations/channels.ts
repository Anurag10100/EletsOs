/** Redis pub/sub channel for graph ingestion lifecycle events. */
export const GRAPH_INGESTION_EVENTS_CHANNEL = 'eletsos:graph:ingestion';

export type GraphIngestionEventType =
  | 'PersonRecordCreated'
  | 'PersonRecordUpdated'
  | 'OrganizationRecordCreated'
  | 'OrganizationRecordUpdated'
  | 'RelationshipCreated';

export interface GraphIngestionEvent {
  type: GraphIngestionEventType;
  integration: string;
  entityId: string;
  at: string;
}
