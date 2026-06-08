import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../../../middleware/asyncHandler.js';
import { createRequireAuth } from '../../../middleware/requireAuth.js';
import { requireRole } from '../../../middleware/requireRole.js';
import {
  buildGmailConnectUrl,
  disconnectGmail,
  getGmailConnectionStatus,
} from '../../../integrations/gmailIntegrationService.js';
import {
  buildHubspotConnectUrl,
  disconnectHubspot,
  getHubspotConnectionStatus,
} from '../../../integrations/hubspotIntegrationService.js';
import { listIntegrationSyncStates } from '../../../integrations/integrationSyncStateRepository.js';
import {
  buildZohoConnectUrl,
  disconnectZoho,
  getZohoConnectionStatus,
  listAvailableZohoForms,
} from '../../../integrations/zohoIntegrationService.js';
import {
  deleteZohoFormSyncConfig,
  listZohoFormSyncConfigs,
  upsertZohoFormSyncConfig,
} from '../../../integrations/zohoFormSyncConfigRepository.js';
import {
  connectWhatsapp,
  disconnectWhatsapp,
  getWhatsappConnectionStatus,
  getWhatsappWebhookInfo,
} from '../../../integrations/whatsappIntegrationService.js';
import {
  buildLinkedInConnectUrl,
  disconnectLinkedIn,
  getLinkedInConnectionStatus,
  getLinkedInRateLimitHealth,
} from '../../../integrations/linkedinIntegrationService.js';
import type { AppDependencies } from '../../../types/deps.js';

/** Admin integration sync status for connected data sources. */
export function createIntegrationsRouter(deps: AppDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps);

  router.use(requireAuth);
  router.use(requireRole('admin'));

  router.get(
    '/sync-status',
    asyncHandler(async (_req: Request, res: Response) => {
      const integrations = await listIntegrationSyncStates(deps.postgres);
      res.json({ integrations });
    })
  );

  router.get(
    '/hubspot/status',
    asyncHandler(async (_req: Request, res: Response) => {
      const [connection, integrations] = await Promise.all([
        getHubspotConnectionStatus(deps.postgres),
        listIntegrationSyncStates(deps.postgres),
      ]);
      const sync = integrations.find((item) => item.integration === 'hubspot') ?? null;
      res.json({ connection, sync });
    })
  );

  router.get(
    '/hubspot/connect-url',
    asyncHandler(async (req: Request, res: Response) => {
      const url = buildHubspotConnectUrl(deps.env, req.auth!.userId);
      res.json({ url });
    })
  );

  router.post(
    '/hubspot/disconnect',
    asyncHandler(async (req: Request, res: Response) => {
      await disconnectHubspot(deps.postgres, req.auth!.userId);
      res.json({ disconnected: true });
    })
  );

  router.get(
    '/gmail/status',
    asyncHandler(async (_req: Request, res: Response) => {
      const [connection, integrations] = await Promise.all([
        getGmailConnectionStatus(deps.postgres),
        listIntegrationSyncStates(deps.postgres),
      ]);
      const sync = integrations.find((item) => item.integration === 'gmail') ?? null;
      res.json({ connection, sync });
    })
  );

  router.get(
    '/gmail/connect-url',
    asyncHandler(async (req: Request, res: Response) => {
      const url = buildGmailConnectUrl(deps.env, req.auth!.userId);
      res.json({ url });
    })
  );

  router.post(
    '/gmail/disconnect',
    asyncHandler(async (req: Request, res: Response) => {
      await disconnectGmail(deps.postgres, req.auth!.userId);
      res.json({ disconnected: true });
    })
  );

  router.get(
    '/zoho/status',
    asyncHandler(async (_req: Request, res: Response) => {
      const [connection, integrations, forms] = await Promise.all([
        getZohoConnectionStatus(deps.postgres),
        listIntegrationSyncStates(deps.postgres),
        listZohoFormSyncConfigs(deps.postgres),
      ]);
      const sync = integrations.find((item) => item.integration === 'zoho') ?? null;
      res.json({ connection, sync, forms });
    })
  );

  router.get(
    '/zoho/connect-url',
    asyncHandler(async (req: Request, res: Response) => {
      const url = buildZohoConnectUrl(deps.env, req.auth!.userId);
      res.json({ url });
    })
  );

  router.post(
    '/zoho/disconnect',
    asyncHandler(async (req: Request, res: Response) => {
      await disconnectZoho(deps.postgres, req.auth!.userId);
      res.json({ disconnected: true });
    })
  );

  router.get(
    '/zoho/available-forms',
    asyncHandler(async (_req: Request, res: Response) => {
      const forms = await listAvailableZohoForms(deps.env);
      res.json({ forms });
    })
  );

  router.get(
    '/zoho/forms',
    asyncHandler(async (_req: Request, res: Response) => {
      const forms = await listZohoFormSyncConfigs(deps.postgres);
      res.json({ forms });
    })
  );

  router.put(
    '/zoho/forms',
    asyncHandler(async (req: Request, res: Response) => {
      const { formId, formName, enabled, pollIntervalSeconds, fieldMapping } = req.body as {
        formId?: string;
        formName?: string;
        enabled?: boolean;
        pollIntervalSeconds?: number;
        fieldMapping?: Record<string, string>;
      };

      if (!formId || !formName) {
        res.status(400).json({
          error: { code: 'INVALID_BODY', message: 'formId and formName are required' },
        });
        return;
      }

      const form = await upsertZohoFormSyncConfig(deps.postgres, {
        formId,
        formName,
        enabled,
        pollIntervalSeconds,
        fieldMapping,
      });
      res.json({ form });
    })
  );

  router.delete(
    '/zoho/forms/:formId',
    asyncHandler(async (req: Request, res: Response) => {
      const deleted = await deleteZohoFormSyncConfig(deps.postgres, req.params.formId!);
      if (!deleted) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Form config not found' } });
        return;
      }
      res.json({ deleted: true });
    })
  );

  router.get(
    '/whatsapp/status',
    asyncHandler(async (_req: Request, res: Response) => {
      const [connection, integrations, webhook] = await Promise.all([
        getWhatsappConnectionStatus(deps.postgres),
        listIntegrationSyncStates(deps.postgres),
        getWhatsappWebhookInfo(deps.env),
      ]);
      const sync = integrations.find((item) => item.integration === 'whatsapp') ?? null;
      res.json({ connection, sync, webhook });
    })
  );

  router.post(
    '/whatsapp/connect',
    asyncHandler(async (req: Request, res: Response) => {
      const { accessToken, phoneNumberId, businessAccountId, displayLabel } = req.body as {
        accessToken?: string;
        phoneNumberId?: string;
        businessAccountId?: string;
        displayLabel?: string;
      };

      if (!accessToken || !phoneNumberId) {
        res.status(400).json({
          error: { code: 'INVALID_BODY', message: 'accessToken and phoneNumberId are required' },
        });
        return;
      }

      const result = await connectWhatsapp(deps.env, {
        accessToken,
        phoneNumberId,
        businessAccountId,
        displayLabel,
      });
      res.json({ connected: true, ...result });
    })
  );

  router.post(
    '/whatsapp/disconnect',
    asyncHandler(async (req: Request, res: Response) => {
      const { phoneNumberId } = req.body as { phoneNumberId?: string };
      if (!phoneNumberId) {
        res.status(400).json({
          error: { code: 'INVALID_BODY', message: 'phoneNumberId is required' },
        });
        return;
      }

      await disconnectWhatsapp(deps.env, phoneNumberId);
      res.json({ disconnected: true });
    })
  );

  router.get(
    '/linkedin/status',
    asyncHandler(async (_req: Request, res: Response) => {
      const [connection, integrations, rateLimit] = await Promise.all([
        getLinkedInConnectionStatus(deps.postgres),
        listIntegrationSyncStates(deps.postgres),
        getLinkedInRateLimitHealth(deps.postgres),
      ]);
      const sync = integrations.find((item) => item.integration === 'linkedin') ?? null;
      res.json({ connection, sync, rateLimit });
    })
  );

  router.get(
    '/linkedin/connect-url',
    asyncHandler(async (req: Request, res: Response) => {
      const url = buildLinkedInConnectUrl(deps.env, req.auth!.userId);
      res.json({ url });
    })
  );

  router.post(
    '/linkedin/disconnect',
    asyncHandler(async (req: Request, res: Response) => {
      await disconnectLinkedIn(deps.postgres, req.auth!.userId);
      res.json({ disconnected: true });
    })
  );

  return router;
}
