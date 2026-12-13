// Request rate limiting. Limits are per client IP and return the standard JSON error shape.
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/environment.js';

function handler(req, res, next, options) {
  res.status(options.statusCode).json({
    success: false,
    message: 'Too many requests. Please try again later.',
  });
}

export function createRateLimiter({ windowMs = env.rateLimitWindowMs, limit = env.rateLimitMax } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler,
  });
}

// Stricter limiter for endpoints that call external APIs.
export function createAnalyzeLimiter() {
  return createRateLimiter({ windowMs: 60 * 1000, limit: Math.max(1, Math.floor(env.rateLimitMax / 5)) });
}
