import { Router, type Request, type Response } from 'express';
import { verifyHmacSignature } from '../../crypto/hmac.js';
import { processHubspotWebhookBatch } from '../../hubspot/webhookHandler.js';
import type { HubspotWebhookEvent } from '../../hubspot/types.js';
import { processWhatsappWebhook } from '../../whatsapp/webhookHandler.js';
import type { WhatsappWebhookPayload } from '../../whatsapp/types.js';
import type { SyncTriggerProcessorDeps } from '../../workers/syncTriggerWorker.js';

export function createWebhooksRouter(deps: SyncTriggerProcessorDeps): Router {
  const router = Router();

  router.get('/whatsapp', (req: Request, res: Response) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const verifyToken = deps.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

    if (
      mode === 'subscribe' &&
      typeof challenge === 'string' &&
      verifyToken &&
      token === verifyToken
    ) {
      res.status(200).send(challenge);
      return;
    }

    res.status(403).json({
      error: { code: 'WEBHOOK_VERIFY_FAILED', message: 'Webhook verification failed' },
    });
  });

  router.post('/:integration', async (req: Request, res: Response) => {
    const integration = req.params.integration;
    if (!integration) {
      res.status(400).json({
        error: { code: 'INVALID_INTEGRATION', message: 'Missing integration identifier' },
      });
      return;
    }

    if (integration === 'hubspot') {
      const signature = req.header('x-hubspot-signature-v3') ?? req.header('x-hub-signature-256') ?? '';
      const secret = deps.env.HUBSPOT_WEBHOOK_SECRET ?? '';

      if (secret) {
        const rawBody =
          typeof req.body === 'string'
            ? req.body
            : Buffer.isBuffer(req.body)
              ? req.body.toString('utf8')
              : JSON.stringify(req.body ?? {});
        const normalizedSig = signature.startsWith('sha256=') ? signature.slice(7) : signature;
        if (!verifyHmacSignature(rawBody, normalizedSig, secret, 'hex')) {
          res.status(401).json({
            error: { code: 'INVALID_SIGNATURE', message: 'Webhook signature verification failed' },
          });
          return;
        }
      }

      const events = Array.isArray(req.body)
        ? (req.body as HubspotWebhookEvent[])
        : req.body
          ? [req.body as HubspotWebhookEvent]
          : [];

      try {
        await processHubspotWebhookBatch(deps, events);
        res.status(202).json({ status: 'accepted', integration, count: events.length });
      } catch (error) {
        res.status(500).json({
          error: {
            code: 'WEBHOOK_PROCESSING_FAILED',
            message: error instanceof Error ? error.message : 'Webhook processing failed',
          },
        });
      }
      return;
    }

    if (integration === 'whatsapp') {
      const signature = req.header('x-hub-signature-256') ?? '';
      const secret = deps.env.WHATSAPP_APP_SECRET ?? '';

      if (secret) {
        const rawBody =
          typeof req.body === 'string'
            ? req.body
            : Buffer.isBuffer(req.body)
              ? req.body.toString('utf8')
              : JSON.stringify(req.body ?? {});
        const normalizedSig = signature.startsWith('sha256=') ? signature.slice(7) : signature;
        if (!verifyHmacSignature(rawBody, normalizedSig, secret, 'hex')) {
          res.status(401).json({
            error: { code: 'INVALID_SIGNATURE', message: 'Webhook signature verification failed' },
          });
          return;
        }
      }

      const payload = (Buffer.isBuffer(req.body)
        ? JSON.parse(req.body.toString('utf8'))
        : req.body) as WhatsappWebhookPayload;

      try {
        const count = await processWhatsappWebhook(deps, payload);
        res.status(202).json({ status: 'accepted', integration, count });
      } catch (error) {
        res.status(500).json({
          error: {
            code: 'WEBHOOK_PROCESSING_FAILED',
            message: error instanceof Error ? error.message : 'Webhook processing failed',
          },
        });
      }
      return;
    }

    res.status(202).json({
      status: 'accepted',
      integration,
      message: 'Webhook received',
    });
  });

  return router;
}
