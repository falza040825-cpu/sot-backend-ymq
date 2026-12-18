import env from '../config/env.js';
import AppError from '../utils/appError.js';
import { sendError } from '../utils/response.js';

export function notFoundHandler(req, res, next) {
  next(
    new AppError(
      404,
      `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
      'NOT_FOUND',
    ),
  );
}

export function globalErrorHandler(err, req, res, _next) {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, {
      statusCode: 400,
      message: 'Payload JSON tidak valid.',
      errorCode: 'INVALID_JSON',
    });
  }

  if (err instanceof AppError) {
    return sendError(res, {
      statusCode: err.statusCode,
      message: err.message,
      errorCode: err.errorCode,
      errors: err.errors,
    });
  }

  console.error('[Unhandled Error]', err);

  const message = env.isProduction
    ? 'Terjadi kesalahan internal pada server.'
    : err?.message || 'Terjadi kesalahan internal pada server.';

  const meta = !env.isProduction && err?.stack ? { stack: err.stack } : {};

  return sendError(res, {
    statusCode: 500,
    message,
    errorCode: 'INTERNAL_ERROR',
    meta,
  });
}

