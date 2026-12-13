// Phase 1 integration tests: app boots, DB is reachable, errors are consistent.
import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { disconnectDatabase, getPrisma } from '../src/config/database.js';

const app = createApp();

afterAll(async () => {
  await disconnectDatabase();
});

describe('GET /api/health', () => {
  it('reports the database as connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, status: 'ok', database: 'connected' });
  });

  it('sets secure HTTP headers and hides the framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
  });
});

describe('error handling', () => {
  it('returns a JSON 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: 'Resource not found.' });
  });

  it('rejects malformed JSON bodies without leaking parser details', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"url": ');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: 'Request body must be valid JSON.' });
  });
});

describe('CORS', () => {
  it('allows the configured frontend origin', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('does not allow unknown origins', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('database schema', () => {
  it('has the User, Video and Download tables migrated', async () => {
    const prisma = getPrisma();
    await expect(prisma.user.count()).resolves.toBeTypeOf('number');
    await expect(prisma.video.count()).resolves.toBeTypeOf('number');
    await expect(prisma.download.count()).resolves.toBeTypeOf('number');
  });
});
