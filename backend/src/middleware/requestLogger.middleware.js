// Access log: method, redacted path, status, duration. No headers or bodies are logged.
import { logger, redactUrl } from '../utils/logger.js';

export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    logger.info('request', { method: req.method, path: redactUrl(req.originalUrl), status: res.statusCode, ms: Math.round(ms) });
  });
  next();
}
