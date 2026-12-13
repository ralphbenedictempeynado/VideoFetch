// Integration tests: registration, login, JWT auth, logout.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAuthRouter } from '../src/routes/auth.routes.js';
import { createRateLimiter } from '../src/middleware/rateLimit.middleware.js';
import { disconnectDatabase, getPrisma } from '../src/config/database.js';

const prisma = getPrisma();
const EMAIL = 'auth-test@videofetch.test';
const PASSWORD = 'correct horse battery';

const unlimited = createRateLimiter({ limit: 10_000 });
const app = createApp({
  globalLimiter: unlimited,
  authRouter: createAuthRouter({ credentialLimiter: unlimited }),
});

let token;

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await disconnectDatabase();
});

describe('registration and login', () => {
  it('registers a user and never returns or stores the plain password', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: ` ${EMAIL.toUpperCase()} `, password: PASSWORD });
    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({ id: expect.any(String), email: EMAIL, createdAt: expect.any(String) });
    expect(JSON.stringify(res.body)).not.toContain(PASSWORD);
    const row = await prisma.user.findUnique({ where: { email: EMAIL } });
    expect(row.passwordHash).not.toBe(PASSWORD);
    expect(row.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it('rejects duplicate emails', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(409);
  });

  it.each([
    [{ email: 'not-an-email', password: PASSWORD }],
    [{ email: EMAIL, password: 'short' }],
    [{ email: EMAIL }],
    [{}],
  ])('validates registration input %j', async (body) => {
    const res = await request(app).post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('logs in with correct credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(200);
    token = res.body.token;
    expect(token).toBeTruthy();
  });

  it('gives the same error for wrong password and unknown email', async () => {
    const a = await request(app).post('/api/auth/login').send({ email: EMAIL, password: 'wrong password' });
    const b = await request(app).post('/api/auth/login').send({ email: 'nobody@videofetch.test', password: PASSWORD });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
  });
});

describe('protected routes', () => {
  it('returns the profile for a valid token', async () => {
    const res = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, user: { id: expect.any(String), email: EMAIL, createdAt: expect.any(String) } });
  });

  it.each([[undefined], ['Bearer'], ['Bearer not.a.jwt'], ['Basic abc']])('rejects authorization header %s', async (h) => {
    const req = request(app).get('/api/auth/profile');
    if (h) req.set('Authorization', h);
    const res = await req;
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: 'Authentication required.' });
  });

  it('rejects a token signed with another secret', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const forged = jwt.sign({ sub: 'x', ver: 0 }, 'attacker-secret');
    const res = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });
});

describe('logout', () => {
  it('invalidates existing tokens', async () => {
    const res = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    const after = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${token}`);
    expect(after.status).toBe(401);
  });
});
