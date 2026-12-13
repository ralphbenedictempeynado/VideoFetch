// Central error handling. Never leaks stack traces or internal messages to clients.
import { ApiError, sendError } from '../utils/response.js';
import { env } from '../config/environment.js';
import { logger, redactUrl } from '../utils/logger.js';

export function notFoundHandler(req, res) {
  return sendError(res, 'Resource not found.', 404);
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return sendError(res, err.message, err.status, err.extra);
  }

  // Malformed JSON body from express.json()
  if (err?.type === 'entity.parse.failed') {
    return sendError(res, 'Request body must be valid JSON.', 400);
  }
  if (err?.type === 'entity.too.large') {
    return sendError(res, 'Request body is too large.', 413);
  }

  // Log only the message (and stack outside production), never request bodies, headers or tokens.
  logger.error('unhandled error', {
    method: req.method,
    path: redactUrl(req.originalUrl),
    error: err?.message,
    ...(env.isProduction ? {} : { stack: err?.stack }),
  });
  return sendError(res, 'An unexpected error occurred.', 500);
}
