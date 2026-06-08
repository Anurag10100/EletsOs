import { Router, type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../../../errors/AppError.js';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import { requireRole } from '../../../middleware/requireRole.js';
import {
  applyConfirmedLinks,
  resolveEntityName,
  validateEntityExists,
} from '../../../memory/memoryEntityLinker.js';
import {
  confirmMemoryItemLink,
  listMemoryItemsForEntity,
  removeMemoryItemLink,
} from '../../../memory/memoryItemLinkRepository.js';
import {
  createMemoryItem,
  deleteMemoryItem,
  getMemoryItemById,
  listMemoryItems,
  updateMemoryItemProcessing,
} from '../../../memory/memoryItemRepository.js';
import {
  dispatchMemoryItemProcessing,
  resolveContentTypeFromMime,
} from '../../../memory/memoryProcessingService.js';
import { submitKnowledgeQuery } from '../../../memory/knowledgeQueryService.js';
import { createMemoryUploadMiddleware } from '../../../memory/uploadMiddleware.js';
import {
  isMemoryContentType,
  isMemoryEntityType,
  isMemorySortBy,
  MEMORY_CONTENT_TYPES,
} from '../../../memory/types.js';
import type { AppDependencies } from '../../../types/deps.js';

interface UploadMetadata {
  title?: string;
  contentType?: string;
  contentAt?: string;
  entityLinks?: Array<{ entityId: string; entityType: string }>;
}

function parseUploadMetadata(raw: unknown): UploadMetadata {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as UploadMetadata;
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object' && raw !== null) {
    return raw as UploadMetadata;
  }
  return {};
}

function parseListFilters(req: Request) {
  const sortRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'recent';
  const contentTypeRaw = typeof req.query.contentType === 'string' ? req.query.contentType : undefined;
  const pageRaw = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
  const pageSizeRaw = typeof req.query.pageSize === 'string' ? Number(req.query.pageSize) : undefined;
  return {
    q: typeof req.query.q === 'string' ? req.query.q : undefined,
    contentType:
      contentTypeRaw && isMemoryContentType(contentTypeRaw) ? contentTypeRaw : undefined,
    source: typeof req.query.source === 'string' ? req.query.source : undefined,
    entityId: typeof req.query.entityId === 'string' ? req.query.entityId : undefined,
    dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
    dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
    sortBy: isMemorySortBy(sortRaw) ? sortRaw : ('recent' as const),
    page: pageRaw,
    pageSize: pageSizeRaw,
  };
}

export function createMemoryRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);
  const upload = createMemoryUploadMiddleware(deps.env);

  router.use(requireAuth);

  router.get(
    '/content-types',
    asyncHandler(async (_req: Request, res: Response) => {
      res.json({ contentTypes: MEMORY_CONTENT_TYPES });
    })
  );

  router.get(
    '/items',
    asyncHandler(async (req: Request, res: Response) => {
      const result = await listMemoryItems(deps.postgres, parseListFilters(req));
      res.json(result);
    })
  );

  router.get(
    '/items/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const item = await getMemoryItemById(deps.postgres, req.params.id!);
      if (!item) {
        throw new AppError(404, 'NOT_FOUND', 'Memory item not found');
      }

      const links = await Promise.all(
        item.links.map(async (link) => ({
          ...link,
          entityName:
            link.entityName ??
            (await resolveEntityName(deps.neo4j, link.entityId, link.entityType)),
        }))
      );

      res.json({ item: { ...item, links } });
    })
  );

  router.post(
    '/items',
    (req: Request, res: Response, next: NextFunction) => {
      upload(req, res, (error: unknown) => {
        if (error instanceof Error) {
          next(new AppError(400, 'INVALID_UPLOAD', error.message));
          return;
        }
        next();
      });
    },
    asyncHandler(async (req: Request, res: Response) => {
      const uploadedFile = (req as Request & { file?: Express.Multer.File }).file;
      const metadata = parseUploadMetadata(req.body.metadata ?? req.body);
      const title =
        typeof metadata.title === 'string' && metadata.title.trim()
          ? metadata.title.trim()
          : uploadedFile?.originalname?.replace(/\.[^.]+$/, '') ?? '';

      if (!title) {
        throw new AppError(400, 'INVALID_BODY', 'title is required');
      }

      const contentTypeRaw =
        metadata.contentType ?? (uploadedFile ? resolveContentTypeFromMime(uploadedFile.mimetype) : 'note');
      if (!isMemoryContentType(contentTypeRaw)) {
        throw new AppError(
          400,
          'INVALID_BODY',
          `contentType must be one of: ${MEMORY_CONTENT_TYPES.join(', ')}`
        );
      }

      const entityLinks = Array.isArray(metadata.entityLinks) ? metadata.entityLinks : [];
      for (const link of entityLinks) {
        if (
          typeof link.entityId !== 'string' ||
          typeof link.entityType !== 'string' ||
          !isMemoryEntityType(link.entityType)
        ) {
          throw new AppError(400, 'INVALID_BODY', 'entityLinks must include entityId and entityType');
        }
        const exists = await validateEntityExists(deps.neo4j, link.entityId, link.entityType);
        if (!exists) {
          throw new AppError(404, 'NOT_FOUND', `Linked entity not found: ${link.entityId}`);
        }
      }

      const item = await createMemoryItem(deps.postgres, {
        title,
        contentType: contentTypeRaw,
        contentAt: typeof metadata.contentAt === 'string' ? metadata.contentAt : null,
        filePath: uploadedFile?.path ?? null,
        uploadedBy: req.auth!.userId,
        processingStatus: 'pending',
      });

      if (entityLinks.length > 0) {
        await applyConfirmedLinks(
          deps.postgres,
          item.id,
          entityLinks
            .filter(
              (link): link is { entityId: string; entityType: import('../../../memory/types.js').MemoryEntityType } =>
                isMemoryEntityType(link.entityType)
            )
            .map((link) => ({ entityId: link.entityId, entityType: link.entityType }))
        );
      }

      let saved;
      try {
        await dispatchMemoryItemProcessing(
          { postgres: deps.postgres, aiAgentServiceUrl: deps.env.AI_AGENT_SERVICE_URL },
          {
            memoryItemId: item.id,
            userId: req.auth!.userId,
            mimeType: uploadedFile?.mimetype,
          }
        );
        saved = await getMemoryItemById(deps.postgres, item.id);
      } catch (dispatchError) {
        await updateMemoryItemProcessing(deps.postgres, item.id, {
          processingStatus: 'failed',
        });
        throw new AppError(
          502,
          'PROCESSING_DISPATCH_FAILED',
          dispatchError instanceof Error ? dispatchError.message : 'Failed to dispatch processing job'
        );
      }

      res.status(201).json({ item: saved });
    })
  );

  router.delete(
    '/items/:id',
    requireRole('admin', 'manager'),
    asyncHandler(async (req: Request, res: Response) => {
      const deleted = await deleteMemoryItem(deps.postgres, req.params.id!);
      if (!deleted) {
        throw new AppError(404, 'NOT_FOUND', 'Memory item not found');
      }
      res.status(204).send();
    })
  );

  router.post(
    '/items/:id/links',
    asyncHandler(async (req: Request, res: Response) => {
      const entityId = req.body?.entityId;
      const entityType = req.body?.entityType;
      if (typeof entityId !== 'string' || typeof entityType !== 'string' || !isMemoryEntityType(entityType)) {
        throw new AppError(400, 'INVALID_BODY', 'entityId and entityType are required');
      }
      const exists = await validateEntityExists(deps.neo4j, entityId, entityType);
      if (!exists) {
        throw new AppError(404, 'NOT_FOUND', 'Entity not found');
      }

      await applyConfirmedLinks(deps.postgres, req.params.id!, [{ entityId, entityType }]);
      const item = await getMemoryItemById(deps.postgres, req.params.id!);
      res.status(201).json({ item });
    })
  );

  router.delete(
    '/items/:id/links/:entityId',
    asyncHandler(async (req: Request, res: Response) => {
      const removed = await removeMemoryItemLink(
        deps.postgres,
        req.params.id!,
        req.params.entityId!
      );
      if (!removed) {
        throw new AppError(404, 'NOT_FOUND', 'Entity link not found');
      }
      const item = await getMemoryItemById(deps.postgres, req.params.id!);
      res.json({ item });
    })
  );

  router.post(
    '/items/:id/links/:entityId/confirm',
    asyncHandler(async (req: Request, res: Response) => {
      const link = await confirmMemoryItemLink(
        deps.postgres,
        req.params.id!,
        req.params.entityId!
      );
      if (!link) {
        throw new AppError(404, 'NOT_FOUND', 'Proposed entity link not found');
      }
      const item = await getMemoryItemById(deps.postgres, req.params.id!);
      res.json({ item });
    })
  );

  router.post(
    '/items/:id/retry',
    asyncHandler(async (req: Request, res: Response) => {
      const item = await getMemoryItemById(deps.postgres, req.params.id!);
      if (!item) {
        throw new AppError(404, 'NOT_FOUND', 'Memory item not found');
      }
      if (item.processingStatus !== 'failed') {
        throw new AppError(400, 'INVALID_STATE', 'Only failed items can be retried');
      }

      await dispatchMemoryItemProcessing(
        { postgres: deps.postgres, aiAgentServiceUrl: deps.env.AI_AGENT_SERVICE_URL },
        {
          memoryItemId: item.id,
          userId: req.auth!.userId,
        }
      );

      const refreshed = await getMemoryItemById(deps.postgres, item.id);
      res.json({ item: refreshed });
    })
  );

  router.get(
    '/entities/:entityId/items',
    asyncHandler(async (req: Request, res: Response) => {
      const items = await listMemoryItemsForEntity(deps.postgres, req.params.entityId!);
      res.json({ items });
    })
  );

  router.post(
    '/query',
    asyncHandler(async (req: Request, res: Response) => {
      const query = req.body?.query;
      if (typeof query !== 'string' || !query.trim()) {
        throw new AppError(400, 'INVALID_BODY', 'query is required');
      }

      const sessionId =
        typeof req.body?.sessionId === 'string' && req.body.sessionId.trim()
          ? req.body.sessionId.trim()
          : undefined;

      try {
        const result = await submitKnowledgeQuery(
          {
            aiAgentServiceUrl: deps.env.AI_AGENT_SERVICE_URL,
            syncTimeoutMs: deps.env.KNOWLEDGE_QUERY_SYNC_TIMEOUT_MS,
          },
          {
            query: query.trim(),
            sessionId,
            userId: req.auth!.userId,
          }
        );
        res.json({ result });
      } catch (error) {
        throw new AppError(
          502,
          'KNOWLEDGE_QUERY_FAILED',
          error instanceof Error ? error.message : 'Knowledge query failed'
        );
      }
    })
  );

  return router;
}
