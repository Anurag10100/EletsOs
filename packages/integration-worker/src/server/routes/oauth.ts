import { Router, type Request, type Response } from 'express';
import type { IntegrationWorkerEnv } from '../../config/env.js';
import { buildGmailAuthorizeUrl, exchangeGmailCode } from '../../gmail/oauth.js';
import { buildHubspotAuthorizeUrl, exchangeHubspotCode } from '../../hubspot/oauth.js';
import { buildLinkedInAuthorizeUrl, exchangeLinkedInCode } from '../../linkedin/oauth.js';
import { buildZohoAuthorizeUrl, exchangeZohoCode } from '../../zoho/oauth.js';
import type { OAuthTokenRepository } from '../../oauth/tokenRepository.js';

export function createOAuthRouter(
  env: IntegrationWorkerEnv,
  tokenRepository: OAuthTokenRepository
): Router {
  const router = Router();

  router.get('/authorize/:integration', (req: Request, res: Response) => {
    const integration = req.params.integration;
    const state = typeof req.query.state === 'string' ? req.query.state : 'default';

    try {
      if (integration === 'hubspot') {
        res.redirect(buildHubspotAuthorizeUrl(env, state));
        return;
      }
      if (integration === 'gmail') {
        res.redirect(buildGmailAuthorizeUrl(env, state));
        return;
      }
      if (integration === 'zoho') {
        res.redirect(buildZohoAuthorizeUrl(env, state));
        return;
      }
      if (integration === 'linkedin') {
        res.redirect(buildLinkedInAuthorizeUrl(env, state));
        return;
      }
      res.status(400).json({
        error: { code: 'UNSUPPORTED_INTEGRATION', message: 'Unsupported integration' },
      });
    } catch (error) {
      res.status(503).json({
        error: {
          code: 'OAUTH_NOT_CONFIGURED',
          message: error instanceof Error ? error.message : 'OAuth not configured',
        },
      });
    }
  });

  router.get('/callback/:integration', async (req: Request, res: Response) => {
    const integration = req.params.integration;
    const code = req.query.code;
    const accountRef = typeof req.query.state === 'string' ? req.query.state : 'default';

    if (!integration || typeof code !== 'string') {
      res.status(400).json({
        error: { code: 'INVALID_CALLBACK', message: 'Missing integration or authorization code' },
      });
      return;
    }

    try {
      if (integration === 'hubspot') {
        await exchangeHubspotCode(env, code, tokenRepository, accountRef);
        res.json({
          status: 'connected',
          integration,
          accountRef,
          message: 'HubSpot connected successfully',
        });
        return;
      }

      if (integration === 'gmail') {
        await exchangeGmailCode(env, code, tokenRepository, accountRef);
        res.json({
          status: 'connected',
          integration,
          accountRef,
          message: 'Gmail connected successfully',
        });
        return;
      }

      if (integration === 'zoho') {
        await exchangeZohoCode(env, code, tokenRepository, accountRef);
        res.json({
          status: 'connected',
          integration,
          accountRef,
          message: 'Zoho Forms connected successfully',
        });
        return;
      }

      if (integration === 'linkedin') {
        await exchangeLinkedInCode(env, code, tokenRepository, accountRef);
        res.json({
          status: 'connected',
          integration,
          accountRef,
          message: 'LinkedIn connected successfully',
        });
        return;
      }

      res.status(400).json({
        error: { code: 'UNSUPPORTED_INTEGRATION', message: 'Unsupported integration' },
      });
    } catch (error) {
      res.status(502).json({
        error: {
          code: 'OAUTH_EXCHANGE_FAILED',
          message: error instanceof Error ? error.message : 'OAuth exchange failed',
        },
      });
    }
  });

  return router;
}
