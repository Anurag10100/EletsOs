import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../errors/AppError.js';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import { requireRole } from '../../../middleware/requireRole.js';
import {
  listOrganizationsDirectory,
  listPeopleDirectory,
} from '../../../graph/directoryRepository.js';
import { scanAndQueueDuplicatesForNode } from '../../../graph/duplicateDetectionService.js';
import {
  deleteOrganization,
  deletePerson,
  findOrganizationDuplicateCandidates,
  findPersonDuplicateCandidates,
} from '../../../graph/duplicateCheckRepository.js';
import { createEvent, getEventById, listEvents, updateEvent } from '../../../graph/eventRepository.js';
import { getGraphNodeById } from '../../../graph/nodeRepository.js';
import {
  createOrganization,
  getOrganizationById,
  updateOrganization,
} from '../../../graph/organizationRepository.js';
import {
  createPerson,
  getPersonById,
  linkPersonWorksAt,
  updatePerson,
} from '../../../graph/personRepository.js';
import {
  createRelationship,
  deleteRelationship,
  isRelationshipKind,
} from '../../../graph/relationshipRepository.js';
import { searchDirectory } from '../../../graph/searchRepository.js';
import {
  assignTopicTag,
  createTopic,
  getTopicById,
  listTopics,
  removeTopicTag,
} from '../../../graph/topicRepository.js';
import { GRAPH_RELATIONSHIP_KINDS } from '../../../graph/types.js';
import type { AppDependencies } from '../../../types/deps.js';
import { createDuplicatesRouter } from './duplicates.js';

function parseSearchFilters(req: Request) {
  const relationshipKindRaw =
    typeof req.query.relationshipKind === 'string' ? req.query.relationshipKind : undefined;
  return {
    q: typeof req.query.q === 'string' ? req.query.q : undefined,
    topicId: typeof req.query.topicId === 'string' ? req.query.topicId : undefined,
    sector: typeof req.query.sector === 'string' ? req.query.sector : undefined,
    eventId: typeof req.query.eventId === 'string' ? req.query.eventId : undefined,
    relationshipKind:
      relationshipKindRaw && isRelationshipKind(relationshipKindRaw)
        ? relationshipKindRaw
        : undefined,
    updatedAfter: typeof req.query.updatedAfter === 'string' ? req.query.updatedAfter : undefined,
    updatedBefore: typeof req.query.updatedBefore === 'string' ? req.query.updatedBefore : undefined,
  };
}

export function createGraphRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);

  router.use(requireAuth);

  router.use('/duplicates', createDuplicatesRouter(deps));

  router.get(
    '/search',
    asyncHandler(async (req: Request, res: Response) => {
      const filters = parseSearchFilters(req);
      const results = await searchDirectory(deps.neo4j, filters);
      res.json({ results });
    })
  );

  router.get(
    '/relationship-kinds',
    asyncHandler(async (_req: Request, res: Response) => {
      res.json({ kinds: GRAPH_RELATIONSHIP_KINDS });
    })
  );

  router.get(
    '/nodes/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const node = await getGraphNodeById(deps.neo4j, req.params.id!);
      if (!node) {
        throw new AppError(404, 'NOT_FOUND', 'Node not found');
      }
      res.json({ node });
    })
  );

  router.get(
    '/topics',
    asyncHandler(async (_req: Request, res: Response) => {
      const topics = await listTopics(deps.neo4j);
      res.json({ topics });
    })
  );

  router.post(
    '/topics',
    requireRole('admin', 'manager'),
    asyncHandler(async (req: Request, res: Response) => {
      const name = req.body?.name;
      if (typeof name !== 'string' || !name.trim()) {
        throw new AppError(400, 'INVALID_BODY', 'name is required');
      }
      const topic = await createTopic(deps.neo4j, name);
      res.status(201).json({ topic });
    })
  );

  router.get(
    '/topics/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const topic = await getTopicById(deps.neo4j, req.params.id!);
      if (!topic) {
        throw new AppError(404, 'NOT_FOUND', 'Topic not found');
      }
      res.json({ topic });
    })
  );

  router.post(
    '/nodes/:id/topics',
    asyncHandler(async (req: Request, res: Response) => {
      const topicId = req.body?.topicId;
      if (typeof topicId !== 'string') {
        throw new AppError(400, 'INVALID_BODY', 'topicId is required');
      }
      await assignTopicTag(deps.neo4j, req.params.id!, topicId);
      const node = await getGraphNodeById(deps.neo4j, req.params.id!);
      res.status(201).json({ node });
    })
  );

  router.delete(
    '/nodes/:id/topics/:topicId',
    asyncHandler(async (req: Request, res: Response) => {
      const removed = await removeTopicTag(deps.neo4j, req.params.id!, req.params.topicId!);
      if (!removed) {
        throw new AppError(404, 'NOT_FOUND', 'Topic tag not found on entity');
      }
      const node = await getGraphNodeById(deps.neo4j, req.params.id!);
      res.json({ node });
    })
  );

  router.get(
    '/events',
    asyncHandler(async (_req: Request, res: Response) => {
      const events = await listEvents(deps.neo4j);
      res.json({ events });
    })
  );

  router.post(
    '/events',
    asyncHandler(async (req: Request, res: Response) => {
      const name = req.body?.name;
      if (typeof name !== 'string' || !name.trim()) {
        throw new AppError(400, 'INVALID_BODY', 'name is required');
      }
      const event = await createEvent(deps.neo4j, {
        name,
        eventDate: typeof req.body.eventDate === 'string' ? req.body.eventDate : undefined,
        location: typeof req.body.location === 'string' ? req.body.location : undefined,
        description: typeof req.body.description === 'string' ? req.body.description : undefined,
      });
      res.status(201).json({ event });
    })
  );

  router.get(
    '/events/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const event = await getEventById(deps.neo4j, req.params.id!);
      if (!event) {
        throw new AppError(404, 'NOT_FOUND', 'Event not found');
      }
      res.json({ event });
    })
  );

  router.patch(
    '/events/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const event = await updateEvent(deps.neo4j, req.params.id!, {
        name: typeof req.body.name === 'string' ? req.body.name : undefined,
        eventDate:
          req.body.eventDate === null || typeof req.body.eventDate === 'string'
            ? req.body.eventDate
            : undefined,
        location:
          req.body.location === null || typeof req.body.location === 'string'
            ? req.body.location
            : undefined,
        description:
          req.body.description === null || typeof req.body.description === 'string'
            ? req.body.description
            : undefined,
      });
      if (!event) {
        throw new AppError(404, 'NOT_FOUND', 'Event not found');
      }
      res.json({ event });
    })
  );

  router.post(
    '/relationships',
    asyncHandler(async (req: Request, res: Response) => {
      const fromId = req.body?.fromId;
      const toId = req.body?.toId;
      const kind = req.body?.kind;
      const confirmDuplicate = req.body?.confirmDuplicate === true;
      if (typeof fromId !== 'string' || typeof toId !== 'string' || typeof kind !== 'string') {
        throw new AppError(400, 'INVALID_BODY', 'fromId, toId, and kind are required');
      }
      if (!isRelationshipKind(kind)) {
        throw new AppError(
          400,
          'INVALID_BODY',
          `kind must be one of: ${GRAPH_RELATIONSHIP_KINDS.join(', ')}`
        );
      }
      await createRelationship(deps.neo4j, fromId, toId, kind, confirmDuplicate);
      const node = await getGraphNodeById(deps.neo4j, fromId);
      res.status(201).json({ node });
    })
  );

  router.delete(
    '/relationships',
    asyncHandler(async (req: Request, res: Response) => {
      const fromId = req.body?.fromId;
      const toId = req.body?.toId;
      const kind = req.body?.kind;
      if (typeof fromId !== 'string' || typeof toId !== 'string' || typeof kind !== 'string') {
        throw new AppError(400, 'INVALID_BODY', 'fromId, toId, and kind are required');
      }
      if (!isRelationshipKind(kind)) {
        throw new AppError(
          400,
          'INVALID_BODY',
          `kind must be one of: ${GRAPH_RELATIONSHIP_KINDS.join(', ')}`
        );
      }
      const deleted = await deleteRelationship(deps.neo4j, fromId, toId, kind);
      if (!deleted) {
        throw new AppError(404, 'NOT_FOUND', 'Relationship not found');
      }
      res.status(204).send();
    })
  );

  router.get(
    '/people',
    asyncHandler(async (req: Request, res: Response) => {
      const directory = await listPeopleDirectory(deps.neo4j, req.query.page, req.query.pageSize);
      res.json(directory);
    })
  );

  router.post(
    '/people',
    asyncHandler(async (req: Request, res: Response) => {
      const name = req.body?.name;
      if (typeof name !== 'string' || !name.trim()) {
        throw new AppError(400, 'INVALID_BODY', 'name is required');
      }
      const email = typeof req.body.email === 'string' ? req.body.email : undefined;
      const confirmDuplicate = req.body?.confirmDuplicate === true;
      const candidates = await findPersonDuplicateCandidates(deps.neo4j, name, email);
      if (candidates.length > 0 && !confirmDuplicate) {
        res.status(409).json({
          error: {
            code: 'POTENTIAL_DUPLICATE',
            message: 'Potential duplicate person records found',
          },
          candidates,
        });
        return;
      }
      const person = await createPerson(deps.neo4j, {
        name,
        email,
        title: typeof req.body.title === 'string' ? req.body.title : undefined,
      });
      await scanAndQueueDuplicatesForNode(deps.neo4j, deps.postgres, 'person', person.id);
      res.status(201).json({ person });
    })
  );

  router.get(
    '/people/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const person = await getPersonById(deps.neo4j, req.params.id!);
      if (!person) {
        throw new AppError(404, 'NOT_FOUND', 'Person not found');
      }
      res.json({ person });
    })
  );

  router.patch(
    '/people/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const person = await updatePerson(deps.neo4j, req.params.id!, {
        name: typeof req.body.name === 'string' ? req.body.name : undefined,
        email: req.body.email === null || typeof req.body.email === 'string' ? req.body.email : undefined,
        title: req.body.title === null || typeof req.body.title === 'string' ? req.body.title : undefined,
      });
      if (!person) {
        throw new AppError(404, 'NOT_FOUND', 'Person not found');
      }
      res.json({ person });
    })
  );

  router.delete(
    '/people/:id',
    requireRole('admin'),
    asyncHandler(async (req: Request, res: Response) => {
      const deleted = await deletePerson(deps.neo4j, req.params.id!);
      if (!deleted) {
        throw new AppError(404, 'NOT_FOUND', 'Person not found');
      }
      res.status(204).send();
    })
  );

  router.post(
    '/people/:id/works-at',
    asyncHandler(async (req: Request, res: Response) => {
      const organizationId = req.body?.organizationId;
      if (typeof organizationId !== 'string') {
        throw new AppError(400, 'INVALID_BODY', 'organizationId is required');
      }
      await linkPersonWorksAt(
        deps.neo4j,
        req.params.id!,
        organizationId,
        typeof req.body.title === 'string' ? req.body.title : undefined
      );
      const person = await getPersonById(deps.neo4j, req.params.id!);
      res.json({ person });
    })
  );

  router.get(
    '/organizations',
    asyncHandler(async (req: Request, res: Response) => {
      const sortBy = req.query.sortBy === 'sponsorScore' ? 'sponsorScore' : 'recent';
      const minSponsorScore =
        typeof req.query.minSponsorScore === 'string'
          ? Number(req.query.minSponsorScore)
          : undefined;

      const directory = await listOrganizationsDirectory(
        deps.neo4j,
        req.query.page,
        req.query.pageSize,
        {
          sortBy,
          minSponsorScore: Number.isFinite(minSponsorScore) ? minSponsorScore : undefined,
        }
      );
      res.json(directory);
    })
  );

  router.post(
    '/organizations',
    asyncHandler(async (req: Request, res: Response) => {
      const name = req.body?.name;
      if (typeof name !== 'string' || !name.trim()) {
        throw new AppError(400, 'INVALID_BODY', 'name is required');
      }
      const confirmDuplicate = req.body?.confirmDuplicate === true;
      const candidates = await findOrganizationDuplicateCandidates(deps.neo4j, name);
      if (candidates.length > 0 && !confirmDuplicate) {
        res.status(409).json({
          error: {
            code: 'POTENTIAL_DUPLICATE',
            message: 'Potential duplicate organization records found',
          },
          candidates,
        });
        return;
      }
      const organization = await createOrganization(deps.neo4j, {
        name,
        website: typeof req.body.website === 'string' ? req.body.website : undefined,
        sector: typeof req.body.sector === 'string' ? req.body.sector : undefined,
      });
      await scanAndQueueDuplicatesForNode(deps.neo4j, deps.postgres, 'organization', organization.id);
      res.status(201).json({ organization });
    })
  );

  router.get(
    '/organizations/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const organization = await getOrganizationById(deps.neo4j, req.params.id!);
      if (!organization) {
        throw new AppError(404, 'NOT_FOUND', 'Organization not found');
      }
      res.json({ organization });
    })
  );

  router.patch(
    '/organizations/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const organization = await updateOrganization(deps.neo4j, req.params.id!, {
        name: typeof req.body.name === 'string' ? req.body.name : undefined,
        website:
          req.body.website === null || typeof req.body.website === 'string'
            ? req.body.website
            : undefined,
        sector:
          req.body.sector === null || typeof req.body.sector === 'string' ? req.body.sector : undefined,
      });
      if (!organization) {
        throw new AppError(404, 'NOT_FOUND', 'Organization not found');
      }
      res.json({ organization });
    })
  );

  router.delete(
    '/organizations/:id',
    requireRole('admin'),
    asyncHandler(async (req: Request, res: Response) => {
      const deleted = await deleteOrganization(deps.neo4j, req.params.id!);
      if (!deleted) {
        throw new AppError(404, 'NOT_FOUND', 'Organization not found');
      }
      res.status(204).send();
    })
  );

  return router;
}
