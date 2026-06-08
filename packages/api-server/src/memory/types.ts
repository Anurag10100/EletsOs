export const MEMORY_CONTENT_TYPES = [
  'document',
  'email',
  'message',
  'form',
  'audio',
  'video',
  'note',
] as const;

export type MemoryContentType = (typeof MEMORY_CONTENT_TYPES)[number];

export const MEMORY_PROCESSING_STATUSES = [
  'pending',
  'processing',
  'ready',
  'failed',
] as const;

export type MemoryProcessingStatus = (typeof MEMORY_PROCESSING_STATUSES)[number];

export const MEMORY_ENTITY_TYPES = ['person', 'organization', 'event'] as const;

export type MemoryEntityType = (typeof MEMORY_ENTITY_TYPES)[number];

export type MemorySortBy = 'recent' | 'content_type' | 'content_date';

export interface MemoryItemLink {
  id: string;
  entityId: string;
  entityType: MemoryEntityType;
  entityName: string | null;
  confirmed: boolean;
  createdAt: string;
}

export interface MemoryItemSummary {
  id: string;
  title: string;
  contentType: MemoryContentType;
  source: string;
  contentAt: string | null;
  processingStatus: MemoryProcessingStatus;
  createdAt: string;
  updatedAt: string;
  links: MemoryItemLink[];
}

export interface MemoryItemDetail extends MemoryItemSummary {
  content: string | null;
  transcript: string | null;
  summary: string | null;
  sourceExternalId: string | null;
  filePath: string | null;
  uploadedBy: string | null;
}

export interface MemoryItemListFilters {
  q?: string;
  contentType?: MemoryContentType;
  source?: string;
  entityId?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: MemorySortBy;
  page?: number;
  pageSize?: number;
}

export interface PaginatedMemoryItems {
  items: MemoryItemSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export function isMemoryContentType(value: string): value is MemoryContentType {
  return (MEMORY_CONTENT_TYPES as readonly string[]).includes(value);
}

export function isMemoryEntityType(value: string): value is MemoryEntityType {
  return (MEMORY_ENTITY_TYPES as readonly string[]).includes(value);
}

export function isMemorySortBy(value: string): value is MemorySortBy {
  return value === 'recent' || value === 'content_type' || value === 'content_date';
}
