// Integration tests: registration, login, JWT auth, logout, TikTok account linking.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAuthRouter } from '../src/routes/auth.routes.js';
import { createVideoRouter } from '../src/routes/video.routes.js';
import { createRateLimiter } from '../src/middleware/rateLimit.middleware.js';
import { disconnectDatabase, getPrisma } from '../src/config/database.js';
import { fakeFetch, OEMBED_ENDPOINT, TOKEN_ENDPOINT, VIDEO_QUERY_ENDPOINT } from './helpers/fakeFetch.js';

const prisma = getPrisma();
const EMAIL = 'auth-test@videofetch.test';
const PASSWORD = 'correct horse battery';
const TT_OWN = '7222222222222222222';

const fetchImpl = fakeFetch({
  [TOKEN_ENDPOINT]: (url, init) => {
    const body = new URLSearchParams(init.body);
    if (body.get('code') !== 'good-code') return { status: 400, body: { error: 'invalid_grant' } };
    return {
      status: 200,
      body: {
        open_id: 'open-123',
        scope: 'user.info.basic,video.list',
        access_token: 'act.secret',
        refresh_token: 'rft.secret',
        expires_in: 86400,
        refresh_expires_in: 31536000,
        token_type: 'Bearer',
      },
    };
  },
  [VIDEO_QUERY_ENDPOINT]: (url, init) => {
    const ids = JSON.parse(init.body).filters.video_ids;
    const videos = ids.includes(TT_OWN) ? [{ id: TT_OWN, title: 'My clip', duration: 42 }] : [];
    return { status: 200, body: { data: { videos }, error: { code: 'ok' } } };
  },
  [OEMBED_ENDPOINT]: () => ({ status: 200, body: { title: 'My clip', author_name: 'me' } }),
});

const unlimited = createRateLimiter({ limit: 10_000 });
const app = createApp({
  globalLimiter: unlimited,
  authRouter: createAuthRouter({ credentialLimiter: unlimited, tiktokOpts: { fetchImpl } }),
  videoRouter: createVideoRouter({ analyzeLimiter: unlimited, services: { youtube: { fetchImpl }, tiktok: { fetchImpl } } }),
});

let token;

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await prisma.video.deleteMany({ where: { videoId: TT_OWN } });
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await prisma.video.deleteMany({ where: { videoId: TT_OWN } });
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
    expect(res.body).toMatchObject({ success: true, user: { email: EMAIL }, tiktok: { configured: true, linked: false } });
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

describe('TikTok Login Kit linking', () => {
  it('starts OAuth with a one-time state', async () => {
    const res = await request(app).post('/api/auth/tiktok/connect').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    const url = new URL(res.body.authorizeUrl);
    expect(url.hostname).toBe('www.tiktok.com');
    const state = url.searchParams.get('state');
    expect(state.length).toBeGreaterThan(30);
    expect(await prisma.oAuthState.findUnique({ where: { id: state } })).not.toBeNull();
  });

  it('rejects a callback with an unknown state (CSRF)', async () => {
    const res = await request(app).get('/api/auth/tiktok/callback').query({ code: 'good-code', state: 'forged' });
    expect(res.status).toBe(303);
    expect(res.headers.location).toBe('http://localhost:5173/account?tiktok=error');
  });

  it('links the account, encrypts tokens, and consumes the state', async () => {
    const start = await request(app).post('/api/auth/tiktok/connect').set('Authorization', `Bearer ${token}`);
    const state = new URL(start.body.authorizeUrl).searchParams.get('state');

    const res = await request(app).get('/api/auth/tiktok/callback').query({ code: 'good-code', state });
    expect(res.headers.location).toBe('http://localhost:5173/account?tiktok=connected');

    const account = await prisma.tikTokAccount.findFirst({ where: { openId: 'open-123' } });
    expect(account.accessTokenEnc).not.toContain('act.secret');
    expect(account.refreshTokenEnc).not.toContain('rft.secret');

    const replay = await request(app).get('/api/auth/tiktok/callback').query({ code: 'good-code', state });
    expect(replay.headers.location).toContain('tiktok=error');
  });

  it('adds Display API data (duration) for the linked user\'s own video', async () => {
    const res = await request(app)
      .post('/api/video/analyze')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: `https://www.tiktok.com/@me/video/${TT_OWN}` });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ownedByUser: true, metadata: { duration: 42 }, downloadAvailable: false });
  });

  it('disconnects TikTok', async () => {
    const res = await request(app).delete('/api/auth/tiktok').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    const profile = await request(app).get('/api/auth/profile').set('Authorization', `Bearer ${token}`);
    expect(profile.body.tiktok.linked).toBe(false);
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
