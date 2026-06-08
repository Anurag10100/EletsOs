import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, toErrorBody } from '../errors/AppError.js';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json(toErrorBody(new AppError(404, 'NOT_FOUND', 'Resource not found')));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json(toErrorBody(err));
    return;
  }

  const message = err instanceof Error ? err.message : 'Unexpected error';
  res.status(500).json(toErrorBody(new AppError(500, 'INTERNAL_ERROR', message)));
};
