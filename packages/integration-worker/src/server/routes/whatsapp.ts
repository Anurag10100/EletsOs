import { Router, type Request, type Response } from 'express';
import type { IntegrationWorkerEnv } from '../../config/env.js';
import { WHATSAPP_API_LIMITATIONS } from '../../whatsapp/limitations.js';
import { connectWhatsapp, disconnectWhatsapp } from '../../whatsapp/connectService.js';
import type { OAuthTokenRepository } from '../../oauth/tokenRepository.js';
import type pg from 'pg';

export function createWhatsappRouter(
  env: IntegrationWorkerEnv,
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository
): Router {
  const router = Router();

  router.get('/webhook-info', (_req: Request, res: Response) => {
    const base = env.WHATSAPP_WEBHOOK_PUBLIC_URL.replace(/\/$/, '');
    res.json({
      webhookUrl: `${base}/webhooks/whatsapp`,
      verifyTokenConfigured: Boolean(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN),
      limitations: WHATSAPP_API_LIMITATIONS,
    });
  });

  router.post('/connect', async (req: Request, res: Response) => {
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

    try {
      const connection = await connectWhatsapp(env, pool, tokenRepository, {
        accessToken,
        phoneNumberId,
        businessAccountId,
        displayLabel,
      });
      res.json({ status: 'connected', ...connection });
    } catch (error) {
      res.status(502).json({
        error: {
          code: 'WHATSAPP_CONNECT_FAILED',
          message: error instanceof Error ? error.message : 'WhatsApp connect failed',
        },
      });
    }
  });

  router.post('/disconnect', async (req: Request, res: Response) => {
    const { phoneNumberId } = req.body as { phoneNumberId?: string };
    if (!phoneNumberId) {
      res.status(400).json({
        error: { code: 'INVALID_BODY', message: 'phoneNumberId is required' },
      });
      return;
    }

    await disconnectWhatsapp(pool, tokenRepository, phoneNumberId);
    res.json({ disconnected: true, phoneNumberId });
  });

  return router;
}
