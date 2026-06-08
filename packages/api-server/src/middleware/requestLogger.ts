import type { IncomingMessage } from 'node:http';
import pino from 'pino';
import { pinoHttp } from 'pino-http';
import type { ApiServerEnv } from '../config/env.js';

export function createLogger(env: ApiServerEnv) {
  return pino({
    level: env.NODE_ENV === 'production' ? 'info' : 'debug',
    base: { service: 'api-server' },
  });
}

export function createRequestLogger(env: ApiServerEnv) {
  const logger = createLogger(env);
  return pinoHttp({
    logger,
    autoLogging: {
      ignore: (req: IncomingMessage) => req.url === '/health',
    },
  });
}
