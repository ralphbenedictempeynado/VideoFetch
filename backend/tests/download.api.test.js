// Integration tests: authorized uploads, permission checks, temporary links, expiry.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { readdir, rm } from 'node:fs/promises';
import { createApp } from '../src/app.js';
import { createAuthRouter } from '../src/routes/auth.routes.js';
import { createDownloadRouter } from '../src/routes/download.routes.js';
import { createRateLimiter } from '../src/middleware/rateLimit.middleware.js';
import { disconnectDatabase, getPrisma } from '../src/config/database.js';
import { cleanupExpired } from '../src/services/download.service.js';

const prisma = getPrisma();
const OWNER = 'dl-owner@videofetch.test';
const OTHER = 'dl-other@videofetch.test';
const STORAGE = '/tmp/videofetch-test-storage';

const unlimited = createRateLimiter({ limit: 10_000 });
const app = createApp({
  globalLimiter: unlimited,
  authRouter: createAuthRouter({ credentialLimiter: unlimited }),
  downloadRouter: createDownloadRouter({ uploadLimiter: unlimited }),
});

// Minimal valid-looking MP4 / WebM headers followed by filler bytes.
function mp4(size = 256) {
  const b = Buffer.alloc(size, 0x11);
  b.writeUInt32BE(32, 0);
  b.write('ftypisom', 4, 'latin1');
  return b;
}
function webm(size = 256) {
  const b = Buffer.alloc(size, 0x22);
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3]).copy(b, 0);
  b.write('webm', 24, 'latin1');
  return b;
}

let ownerToken;
let otherToken;
let ownerId;

async function makeUser(email) {
  await prisma.user.deleteMany({ where: { email } });
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password-123' });
  return res.body;
}

function upload(token, body, { type = 'video/mp4', rights = 'owner', query = {} } = {}) {
  const req = request(app).post('/api/download/upload').query({ fileName: 'My clip.mp4', ...query }).set('Content-Type', type);
  if (token) req.set('Authorization', `Bearer ${token}`);
  if (rights) req.set('X-Rights-Confirmation', rights);
  return req.send(body);
}

beforeAll(async () => {
  await rm(STORAGE, { recursive: true, force: true });
  const owner = await makeUser(OWNER);
  ownerToken = owner.token;
  ownerId = owner.user.id;
  otherToken = (await makeUser(OTHER)).token;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: [OWNER, OTHER] } } });
  await disconnectDatabase();
});

describe('uploads', () => {
  it('requires authentication', async () => {
    const res = await upload(null, mp4());
    expect(res.status).toBe(401);
  });

  it('requires a rights confirmation', async () => {
    const res = await upload(ownerToken, mp4(), { rights: null });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/confirm/);
  });

  it('rejects disallowed MIME types', async () => {
    const res = await upload(ownerToken, Buffer.from('#!/bin/sh\nrm -rf /'), { type: 'application/x-sh' });
    expect(res.status).toBe(415);
  });

  it('rejects files whose content does not match the declared type', async () => {
    const res = await upload(ownerToken, Buffer.from('<html><script>alert(1)</script></html>'.padEnd(200, ' ')));
    expect(res.status).toBe(415);
    const res2 = await upload(ownerToken, webm(), { type: 'video/mp4' });
    expect(res2.status).toBe(415);
  });

  it('rejects oversized uploads by Content-Length and by streamed size', async () => {
    const res = await upload(ownerToken, mp4(5000));
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ success: false, message: 'File is too large.' });
  });

  it('leaves no partial files behind after rejected uploads', async () => {
    const files = await readdir(STORAGE).catch(() => []);
    const rows = await prisma.download.findMany({ where: { userId: ownerId } });
    expect(files.length).toBe(rows.length);
  });

  it('stores a valid upload with a sanitized name and server-generated key', async () => {
    const res = await upload(ownerToken, mp4(), { query: { fileName: '../../etc/passwd<>.mp4' } });
    expect(res.status).toBe(201);
    expect(res.body.file).toMatchObject({ fileName: '_.._etc_passwd.mp4', fileSize: 256, mimeType: 'video/mp4', permissionStatus: 'granted' });
    const row = await prisma.download.findUnique({ where: { id: res.body.file.id } });
    expect(row.filePath).toMatch(/^[0-9a-f-]{36}\.mp4$/);
  });

  it('accepts WebM', async () => {
    const res = await upload(ownerToken, webm(), { type: 'video/webm', query: { fileName: 'clip' } });
    expect(res.status).toBe(201);
    expect(res.body.file.fileName).toBe('clip.webm');
  });

  it('lists only the user\'s own files', async () => {
    const mine = await request(app).get('/api/download/mine').set('Authorization', `Bearer ${ownerToken}`);
    const theirs = await request(app).get('/api/download/mine').set('Authorization', `Bearer ${otherToken}`);
    expect(mine.body.files.length).toBe(2);
    expect(theirs.body.files).toEqual([]);
  });
});

describe('temporary download links', () => {
  let fileId;
  beforeAll(async () => {
    const res = await upload(ownerToken, mp4(300), { query: { fileName: 'Résumé clip' } });
    fileId = res.body.file.id;
  });

  it('refuses unauthenticated link requests', async () => {
    const res = await request(app).post('/api/download/request').send({ downloadId: fileId });
    expect(res.status).toBe(401);
  });

  it('refuses link requests for another user\'s file', async () => {
    const res = await request(app).post('/api/download/request').set('Authorization', `Bearer ${otherToken}`).send({ downloadId: fileId });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: 'No authorized download source is available.' });
  });

  it('refuses requests for a YouTube video: there is no authorized source', async () => {
    const res = await request(app)
      .post('/api/download/request')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ platform: 'youtube', videoId: 'dQw4w9WgXcQ' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('refuses unknown download IDs', async () => {
    const res = await request(app)
      .post('/api/download/request')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ downloadId: '00000000-0000-4000-8000-000000000000' });
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('No authorized download source is available.');
  });

  it('creates a link and serves the file with safe headers', async () => {
    const link = await request(app).post('/api/download/request').set('Authorization', `Bearer ${ownerToken}`).send({ downloadId: fileId });
    expect(link.status).toBe(201);
    expect(new Date(link.body.expiresAt).getTime()).toBeGreaterThan(Date.now());

    const res = await request(app).get(link.body.downloadUrl).buffer(true).parse((r, cb) => {
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('video/mp4');
    expect(res.headers['content-disposition']).toBe(`attachment; filename="R_sum_ clip.mp4"; filename*=UTF-8''R%C3%A9sum%C3%A9%20clip.mp4`);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body.length).toBe(300);
  });

  it('refuses retrieval without a token', async () => {
    const res = await request(app).get(`/api/download/${fileId}`);
    expect(res.status).toBe(401);
  });

  it('refuses a token for a different file', async () => {
    const other = await upload(ownerToken, mp4());
    const link = await request(app).post('/api/download/request').set('Authorization', `Bearer ${ownerToken}`).send({ downloadId: other.body.file.id });
    const token = new URL(link.body.downloadUrl, 'http://x').searchParams.get('token');
    const res = await request(app).get(`/api/download/${fileId}`).query({ token });
    expect(res.status).toBe(403);
  });

  it('refuses forged and login tokens', async () => {
    const forged = jwt.sign({ purpose: 'download', did: fileId, sub: ownerId }, 'wrong-secret');
    expect((await request(app).get(`/api/download/${fileId}`).query({ token: forged })).status).toBe(401);
    expect((await request(app).get(`/api/download/${fileId}`).query({ token: ownerToken })).status).toBe(403);
  });

  it('returns 410 for an expired link', async () => {
    const expired = jwt.sign({ purpose: 'download', did: fileId, sub: ownerId, exp: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_SECRET || (await import('../src/config/environment.js')).env.jwtSecret);
    const res = await request(app).get(`/api/download/${fileId}`).query({ token: expired });
    expect(res.status).toBe(410);
    expect(res.body.message).toBe('This download link has expired.');
  });

  it('rejects path traversal in the download id', async () => {
    const res = await request(app).get('/api/download/..%2F..%2Fetc%2Fpasswd').query({ token: 'x' });
    expect(res.status).toBe(404);
  });

  it('expires files: valid links stop working and cleanup removes the bytes', async () => {
    const link = await request(app).post('/api/download/request').set('Authorization', `Bearer ${ownerToken}`).send({ downloadId: fileId });
    await prisma.download.update({ where: { id: fileId }, data: { expiresAt: new Date(Date.now() - 1000) } });

    const res = await request(app).get(link.body.downloadUrl);
    expect(res.status).toBe(410);

    const again = await request(app).post('/api/download/request').set('Authorization', `Bearer ${ownerToken}`).send({ downloadId: fileId });
    expect(again.status).toBe(404);

    const row = await prisma.download.findUnique({ where: { id: fileId } });
    expect(await cleanupExpired()).toBeGreaterThanOrEqual(1);
    const files = await readdir(STORAGE);
    expect(files).not.toContain(row.filePath);
    expect((await prisma.download.findUnique({ where: { id: fileId } })).permissionStatus).toBe('expired');
  });

  it('lets only the owner delete a file', async () => {
    const f = await upload(ownerToken, mp4());
    const id = f.body.file.id;
    expect((await request(app).delete(`/api/download/${id}`).set('Authorization', `Bearer ${otherToken}`)).status).toBe(404);
    expect((await request(app).delete(`/api/download/${id}`).set('Authorization', `Bearer ${ownerToken}`)).status).toBe(200);
    expect(await prisma.download.findUnique({ where: { id } })).toBeNull();
  });
});
