import type { RequestHandler } from 'express';

/** Forwards rejected promises from async route handlers to Express error middleware. */
export function asyncHandler(handler: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
