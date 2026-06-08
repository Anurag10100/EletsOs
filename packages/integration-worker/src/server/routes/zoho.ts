import { Router, type Request, type Response } from 'express';
import type { IntegrationWorkerEnv } from '../../config/env.js';
import { listZohoForms } from '../../zoho/apiClient.js';
import { getZohoAccessToken } from '../../zoho/oauth.js';
import type { OAuthTokenRepository } from '../../oauth/tokenRepository.js';
import type pg from 'pg';

export function createZohoRouter(
  env: IntegrationWorkerEnv,
  pool: pg.Pool,
  tokenRepository: OAuthTokenRepository
): Router {
  const router = Router();

  router.get('/forms', async (_req: Request, res: Response) => {
    try {
      const accountRefs = await tokenRepository.listAccountRefs('zoho');
      if (accountRefs.length === 0) {
        res.status(400).json({
          error: { code: 'NOT_CONNECTED', message: 'Zoho is not connected' },
        });
        return;
      }

      const accessToken = await getZohoAccessToken(env, pool, tokenRepository, accountRefs[0]!);
      const forms = await listZohoForms(env, accessToken);
      res.json({
        forms: forms.map((form) => ({
          formId: form.form_id,
          formName: form.display_name ?? form.form_name ?? form.link_name ?? form.form_id,
        })),
      });
    } catch (error) {
      res.status(502).json({
        error: {
          code: 'ZOHO_LIST_FORMS_FAILED',
          message: error instanceof Error ? error.message : 'Failed to list Zoho forms',
        },
      });
    }
  });

  return router;
}
