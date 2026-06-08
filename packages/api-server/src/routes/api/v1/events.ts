import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../errors/AppError.js';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import {
  dispatchGenerateEventDraft,
  dispatchRegenerateDraftSection,
} from '../../../events/eventDraftDispatchService.js';
import {
  ActivationValidationError,
  activateEventDraft,
} from '../../../events/eventActivationService.js';
import {
  createEventDraft,
  discardEventDraft,
  getEventDraftById,
  listEventDrafts,
  updateEventDraftMetadata,
  updateEventDraftSection,
} from '../../../events/eventDraftRepository.js';
import { getEventById, listActiveEvents } from '../../../events/eventRepository.js';
import {
  TaskDeletionBlockedError,
  TaskDependencyError,
  createTaskForEvent,
  deleteTaskForEvent,
  generateTasksForEvent,
  updateTaskForEvent,
} from '../../../apm/taskService.js';
import { acknowledgeRiskFlag } from '../../../apm/riskFlagRepository.js';
import { dispatchGenerateStatusReport } from '../../../apm/statusReportDispatchService.js';
import {
  getStatusReportById,
  listStatusReportsForEvent,
} from '../../../apm/statusReportRepository.js';
import { getEventWorkspaceView } from '../../../apm/workspaceService.js';
import { isEventDraftSectionKey } from '../../../events/types.js';
import type { TaskStatus } from '../../../apm/types.js';
import type { AppDependencies } from '../../../types/deps.js';

export function createEventsRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);

  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (_req: Request, res: Response) => {
      const events = await listActiveEvents(deps.postgres);
      res.json({ events });
    })
  );

  router.get(
    '/drafts',
    asyncHandler(async (_req: Request, res: Response) => {
      const drafts = await listEventDrafts(deps.postgres);
      res.json({ drafts });
    })
  );

  router.post(
    '/drafts',
    asyncHandler(async (req: Request, res: Response) => {
      const title = req.body?.title;
      const vertical = req.body?.vertical;
      if (typeof title !== 'string' || !title.trim() || typeof vertical !== 'string' || !vertical.trim()) {
        throw new AppError(400, 'INVALID_BODY', 'title and vertical are required');
      }

      const draft = await createEventDraft(deps.postgres, {
        title: title.trim(),
        vertical: vertical.trim(),
        geographicFocus:
          typeof req.body?.geographicFocus === 'string' ? req.body.geographicFocus.trim() : null,
        targetDate: typeof req.body?.targetDate === 'string' ? req.body.targetDate : null,
        sourceOpportunityId:
          typeof req.body?.opportunityId === 'string' ? req.body.opportunityId : null,
        createdBy: req.auth!.userId,
        context: typeof req.body?.context === 'object' && req.body.context ? req.body.context : {},
        status: 'pending',
      });

      try {
        const job = await dispatchGenerateEventDraft(deps.env.AI_AGENT_SERVICE_URL, {
          eventDraftId: draft.id,
          userId: req.auth!.userId,
          title: draft.title,
          vertical: draft.vertical,
          geographicFocus: draft.geographicFocus,
          targetDate: draft.targetDate,
          opportunityId: draft.sourceOpportunityId,
          context: draft.context,
        });
        res.status(201).json({ draft, jobId: job.jobId });
      } catch (error) {
        throw new AppError(
          502,
          'DRAFT_DISPATCH_FAILED',
          error instanceof Error ? error.message : 'Failed to dispatch draft generation'
        );
      }
    })
  );

  router.get(
    '/drafts/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const draft = await getEventDraftById(deps.postgres, req.params.id!);
      if (!draft) {
        throw new AppError(404, 'NOT_FOUND', 'Event draft not found');
      }
      res.json({ draft });
    })
  );

  router.patch(
    '/drafts/:id/sections/:section',
    asyncHandler(async (req: Request, res: Response) => {
      const section = req.params.section!;
      if (!isEventDraftSectionKey(section)) {
        throw new AppError(400, 'INVALID_SECTION', 'Unknown draft section');
      }

      const content = req.body?.content;
      if (typeof content !== 'string') {
        throw new AppError(400, 'INVALID_BODY', 'content is required');
      }

      const draft = await getEventDraftById(deps.postgres, req.params.id!);
      if (!draft || draft.status === 'discarded' || draft.status === 'activated') {
        throw new AppError(404, 'NOT_FOUND', 'Event draft not found');
      }

      const existing = draft.sections[section];
      const updated = await updateEventDraftSection(deps.postgres, draft.id, section, {
        content,
        sources: existing?.sources ?? ['manual'],
        manuallyEdited: true,
        generatedAt: existing?.generatedAt ?? new Date().toISOString(),
      });

      res.json({ draft: updated });
    })
  );

  router.post(
    '/drafts/:id/regenerate/:section',
    asyncHandler(async (req: Request, res: Response) => {
      const section = req.params.section!;
      if (!isEventDraftSectionKey(section)) {
        throw new AppError(400, 'INVALID_SECTION', 'Unknown draft section');
      }

      const draft = await getEventDraftById(deps.postgres, req.params.id!);
      if (!draft || draft.status === 'discarded' || draft.status === 'activated') {
        throw new AppError(404, 'NOT_FOUND', 'Event draft not found');
      }

      if (draft.sections[section]?.manuallyEdited) {
        throw new AppError(400, 'SECTION_LOCKED', 'Manually edited sections cannot be regenerated');
      }

      try {
        const job = await dispatchRegenerateDraftSection(deps.env.AI_AGENT_SERVICE_URL, {
          eventDraftId: draft.id,
          userId: req.auth!.userId,
          section,
          title: draft.title,
          vertical: draft.vertical,
          context: draft.context,
        });
        res.status(202).json({ jobId: job.jobId, status: 'queued' });
      } catch (error) {
        throw new AppError(
          502,
          'REGENERATE_DISPATCH_FAILED',
          error instanceof Error ? error.message : 'Failed to dispatch section regeneration'
        );
      }
    })
  );

  router.patch(
    '/drafts/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const draft = await getEventDraftById(deps.postgres, req.params.id!);
      if (!draft || draft.status === 'discarded' || draft.status === 'activated') {
        throw new AppError(404, 'NOT_FOUND', 'Event draft not found');
      }

      const targetDate =
        typeof req.body?.targetDate === 'string' ? req.body.targetDate : undefined;
      const revenueTargets = req.body?.revenueTargets;
      const context =
        revenueTargets !== undefined
          ? {
              ...draft.context,
              revenueTargets: Array.isArray(revenueTargets)
                ? revenueTargets
                    .map((value: unknown) => Number(value))
                    .filter((value: number) => Number.isFinite(value) && value > 0)
                : draft.context.revenueTargets,
            }
          : undefined;

      const updated = await updateEventDraftMetadata(deps.postgres, draft.id, {
        targetDate,
        context,
      });
      if (!updated) {
        throw new AppError(404, 'NOT_FOUND', 'Event draft not found');
      }
      res.json({ draft: updated });
    })
  );

  router.post(
    '/drafts/:id/activate',
    asyncHandler(async (req: Request, res: Response) => {
      try {
        const result = await activateEventDraft(
          deps.postgres,
          deps.redis.cache,
          req.params.id!,
          req.auth!.userId
        );
        res.status(201).json({
          event: result.event,
          draft: result.draft,
          tasksGenerated: {
            count: result.tasks.length,
            milestonesCreated: result.milestonesCreated,
            tasks: result.tasks,
          },
        });
      } catch (error) {
        if (error instanceof ActivationValidationError) {
          throw new AppError(400, error.code, error.message, { fields: error.errors });
        }
        if (error instanceof Error) {
          if (error.message === 'Event draft not found') {
            throw new AppError(404, 'NOT_FOUND', error.message);
          }
          if (error.message === 'Event draft is not ready for activation') {
            throw new AppError(409, 'DRAFT_NOT_READY', error.message);
          }
        }
        throw error;
      }
    })
  );

  router.delete(
    '/drafts/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const confirm = req.get('X-Confirm-Discard');
      if (confirm !== 'true') {
        throw new AppError(
          400,
          'CONFIRMATION_REQUIRED',
          'Set X-Confirm-Discard: true to permanently discard this draft.'
        );
      }

      const deleted = await discardEventDraft(deps.postgres, req.params.id!);
      if (!deleted) {
        throw new AppError(404, 'NOT_FOUND', 'Event draft not found or cannot be discarded');
      }
      res.status(204).send();
    })
  );

  router.get(
    '/:id/workspace',
    asyncHandler(async (req: Request, res: Response) => {
      const event = await getEventById(deps.postgres, req.params.id!);
      if (!event) {
        throw new AppError(404, 'NOT_FOUND', 'Event not found');
      }

      const workspace = await getEventWorkspaceView(deps.postgres, event.id);
      res.json({ event, ...workspace });
    })
  );

  router.get(
    '/:id/tasks',
    asyncHandler(async (req: Request, res: Response) => {
      const event = await getEventById(deps.postgres, req.params.id!);
      if (!event) {
        throw new AppError(404, 'NOT_FOUND', 'Event not found');
      }
      const workspace = await getEventWorkspaceView(deps.postgres, event.id);
      res.json({ tasks: workspace.tasks, milestones: workspace.milestones });
    })
  );

  router.post(
    '/:id/tasks/generate',
    asyncHandler(async (req: Request, res: Response) => {
      try {
        const generation = await generateTasksForEvent(
          deps.postgres,
          deps.redis.cache,
          req.params.id!,
          req.auth!.userId
        );
        res.status(201).json({
          tasksGenerated: {
            count: generation.tasks.length,
            milestonesCreated: generation.milestonesCreated,
            tasks: generation.tasks,
          },
        });
      } catch (error) {
        if (error instanceof Error) {
          if (error.message === 'Tasks already exist for this event') {
            throw new AppError(409, 'TASKS_EXIST', error.message);
          }
          if (error.message === 'Event has no source draft for task generation') {
            throw new AppError(400, 'NO_SOURCE_DRAFT', error.message);
          }
        }
        throw error;
      }
    })
  );

  router.post(
    '/:id/tasks',
    asyncHandler(async (req: Request, res: Response) => {
      const body = req.body ?? {};
      if (typeof body.title !== 'string' || !body.title.trim()) {
        throw new AppError(400, 'INVALID_BODY', 'title is required');
      }

      try {
        const task = await createTaskForEvent(deps.postgres, deps.redis.cache, req.params.id!, {
          title: body.title.trim(),
          description: typeof body.description === 'string' ? body.description : null,
          milestoneId: typeof body.milestoneId === 'string' ? body.milestoneId : null,
          dueDate: typeof body.dueDate === 'string' ? body.dueDate : null,
          dependencyIds: Array.isArray(body.dependencyIds)
            ? body.dependencyIds.filter((id: unknown): id is string => typeof id === 'string')
            : undefined,
        });
        res.status(201).json({ task });
      } catch (error) {
        if (error instanceof TaskDependencyError) {
          throw new AppError(400, error.code, error.message);
        }
        throw error;
      }
    })
  );

  router.put(
    '/:id/tasks/:taskId',
    asyncHandler(async (req: Request, res: Response) => {
      const body = req.body ?? {};
      const patch: {
        title?: string;
        description?: string | null;
        milestoneId?: string | null;
        dueDate?: string | null;
        status?: TaskStatus;
        assigneeId?: string | null;
        dependencyIds?: string[];
      } = {};

      if (typeof body.title === 'string') {
        patch.title = body.title;
      }
      if (body.description === null || typeof body.description === 'string') {
        patch.description = body.description;
      }
      if (body.milestoneId === null || typeof body.milestoneId === 'string') {
        patch.milestoneId = body.milestoneId;
      }
      if (body.dueDate === null || typeof body.dueDate === 'string') {
        patch.dueDate = body.dueDate;
      }
      if (typeof body.status === 'string') {
        patch.status = body.status as TaskStatus;
      }
      if (body.assigneeId === null || typeof body.assigneeId === 'string') {
        patch.assigneeId = body.assigneeId;
      }
      if (Array.isArray(body.dependencyIds)) {
        patch.dependencyIds = body.dependencyIds.filter(
          (id: unknown): id is string => typeof id === 'string'
        );
      }

      try {
        const task = await updateTaskForEvent(
          deps.postgres,
          deps.redis.cache,
          req.params.id!,
          req.params.taskId!,
          patch
        );
        if (!task) {
          throw new AppError(404, 'NOT_FOUND', 'Task not found');
        }
        res.json({ task });
      } catch (error) {
        if (error instanceof TaskDependencyError) {
          throw new AppError(400, error.code, error.message);
        }
        throw error;
      }
    })
  );

  router.post(
    '/:id/status-report',
    asyncHandler(async (req: Request, res: Response) => {
      const event = await getEventById(deps.postgres, req.params.id!);
      if (!event) {
        throw new AppError(404, 'NOT_FOUND', 'Event not found');
      }

      try {
        const job = await dispatchGenerateStatusReport(deps.env.AI_AGENT_SERVICE_URL, {
          eventId: event.id,
          userId: req.auth!.userId,
        });
        res.status(202).json({ jobId: job.jobId });
      } catch (error) {
        throw new AppError(
          502,
          'DISPATCH_FAILED',
          error instanceof Error ? error.message : 'Failed to dispatch status report generation'
        );
      }
    })
  );

  router.get(
    '/:id/status-reports',
    asyncHandler(async (req: Request, res: Response) => {
      const event = await getEventById(deps.postgres, req.params.id!);
      if (!event) {
        throw new AppError(404, 'NOT_FOUND', 'Event not found');
      }
      const reports = await listStatusReportsForEvent(deps.postgres, event.id);
      res.json({ reports });
    })
  );

  router.get(
    '/:id/status-reports/:reportId',
    asyncHandler(async (req: Request, res: Response) => {
      const report = await getStatusReportById(
        deps.postgres,
        req.params.id!,
        req.params.reportId!
      );
      if (!report) {
        throw new AppError(404, 'NOT_FOUND', 'Status report not found');
      }
      res.json({ report });
    })
  );

  router.patch(
    '/:id/risk-flags/:flagId/acknowledge',
    asyncHandler(async (req: Request, res: Response) => {
      const note =
        typeof req.body?.note === 'string' && req.body.note.trim() ? req.body.note.trim() : null;
      const flag = await acknowledgeRiskFlag(
        deps.postgres,
        req.params.id!,
        req.params.flagId!,
        req.auth!.userId,
        note
      );
      if (!flag) {
        throw new AppError(404, 'NOT_FOUND', 'Risk flag not found or already resolved');
      }
      res.json({ riskFlag: flag });
    })
  );

  router.delete(
    '/:id/tasks/:taskId',
    asyncHandler(async (req: Request, res: Response) => {
      const confirm = req.get('X-Confirm-Delete') === 'true';
      try {
        const deleted = await deleteTaskForEvent(
          deps.postgres,
          deps.redis.cache,
          req.params.id!,
          req.params.taskId!,
          confirm
        );
        if (!deleted) {
          throw new AppError(404, 'NOT_FOUND', 'Task not found');
        }
        res.status(204).send();
      } catch (error) {
        if (error instanceof TaskDeletionBlockedError) {
          throw new AppError(409, error.code, error.message, { dependents: error.dependents });
        }
        throw error;
      }
    })
  );

  return router;
}
