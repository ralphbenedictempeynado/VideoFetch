// Cross-cutting security tests: headers, CORS, body limits, rate limiting, error and log hygiene.
import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createApp } from '../src/app.js';
import { createRateLimiter } from '../src/middleware/rateLimit.middleware.js';
import { errorHandler } from '../src/middleware/error.middleware.js';
import { redactUrl } from '../src/utils/logger.js';
import { disconnectDatabase } from '../src/config/database.js';

const app = createApp({ globalLimiter: createRateLimiter({ limit: 10_000 }) });

afterAll(async () => {
  await disconnectDatabase();
});

describe('HTTP security headers', () => {
  it('uses a locked-down CSP and safe defaults for API responses', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=/);
  });
});

describe('CORS', () => {
  it('answers preflight for the allowed origin with only the needed headers', async () => {
    const res = await request(app)
      .options('/api/video/analyze')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,authorization');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    expect(res.headers['access-control-allow-headers']).toContain('Authorization');
  });

  it('gives no CORS grant to other origins', async () => {
    const res = await request(app)
      .options('/api/video/analyze')
      .set('Origin', 'https://attacker.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('request body limits', () => {
  it('rejects oversized JSON bodies with 413', async () => {
    const res = await request(app).post('/api/video/analyze').send({ url: 'https://youtu.be/' + 'a'.repeat(20_000) });
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ success: false, message: 'Request body is too large.' });
  });
});

describe('global rate limiting', () => {
  it('limits all API routes per client', async () => {
    const limited = createApp({ globalLimiter: createRateLimiter({ windowMs: 60_000, limit: 3 }) });
    for (let i = 0; i < 3; i += 1) await request(limited).get('/api/health');
    const res = await request(limited).get('/api/health');
    expect(res.status).toBe(429);
    expect(res.body.success).toBe(false);
  });
});

describe('safe error handling', () => {
  it('never leaks internal error messages or stacks', async () => {
    const boom = express();
    boom.get('/x', () => {
      throw new Error('connect ECONNREFUSED postgres://admin:hunter2@db:5432');
    });
    boom.use(errorHandler);
    const res = await request(boom).get('/x');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: 'An unexpected error occurred.' });
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
  });
});

describe('log redaction', () => {
  it.each([
    ['/api/download/abc?token=eyJhbGci.secret', '/api/download/abc?token=[REDACTED]'],
    ['/api/auth/tiktok/callback?code=xyz&state=abc&scopes=video.list', '/api/auth/tiktok/callback?code=[REDACTED]&state=[REDACTED]&scopes=video.list'],
    ['/api/health', '/api/health'],
  ])('%s', (input, out) => {
    expect(redactUrl(input)).toBe(out);
  });
});
