// API integration tests for /api/video against the real database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createVideoRouter } from '../src/routes/video.routes.js';
import { createUrlValidator } from '../src/validators/url.validator.js';
import { createRateLimiter } from '../src/middleware/rateLimit.middleware.js';
import { ShortLinkError } from '../src/services/tiktokShortLink.service.js';
import { disconnectDatabase, getPrisma } from '../src/config/database.js';
import { fakeFetch, OEMBED_ENDPOINT, YT_ENDPOINT } from './helpers/fakeFetch.js';

const YT = 'aTestVid001';
const TT = '7000000000000000001';

// Fake resolver so tests never hit the network.
async function fakeResolver(url) {
  if (url.pathname.includes('ZMgood')) return { videoId: TT, username: 'creator' };
  throw new ShortLinkError('unresolvable');
}

// Platform APIs report "temporarily unavailable" here; metadata.api.test.js covers successful retrieval.
const fetchImpl = fakeFetch({
  [YT_ENDPOINT]: () => ({ status: 503, body: { error: { errors: [{ reason: 'backendError' }] } } }),
  [OEMBED_ENDPOINT]: () => ({ status: 500, body: {} }),
});
const services = { youtube: { fetchImpl }, tiktok: { fetchImpl } };

const unlimited = createRateLimiter({ limit: 10_000 });
const app = createApp({
  globalLimiter: unlimited,
  videoRouter: createVideoRouter({
    urlValidator: createUrlValidator({ resolveShortLink: fakeResolver }),
    analyzeLimiter: unlimited,
    services,
  }),
});

const prisma = getPrisma();

beforeAll(async () => {
  await prisma.video.deleteMany({ where: { videoId: { in: [YT, TT] } } });
  await prisma.video.create({
    data: {
      platform: 'youtube',
      videoId: YT,
      title: 'Cached test video',
      creator: 'Test Channel',
      thumbnailUrl: `https://i.ytimg.com/vi/${YT}/hqdefault.jpg`,
      duration: 212,
      originalUrl: `https://www.youtube.com/watch?v=${YT}`,
    },
  });
});

afterAll(async () => {
  await prisma.video.deleteMany({ where: { videoId: { in: [YT, TT] } } });
  await disconnectDatabase();
});

const analyze = (body) => request(app).post('/api/video/analyze').send(body);

describe('POST /api/video/analyze', () => {
  it('recognizes a YouTube URL and returns fresh cached metadata without calling the API', async () => {
    const res = await analyze({ url: `https://www.youtube.com/watch?v=${YT}` });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      platform: 'youtube',
      videoId: YT,
      watchUrl: `https://www.youtube.com/watch?v=${YT}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${YT}`,
      metadata: { title: 'Cached test video', creator: 'Test Channel', duration: 212 },
      downloadAvailable: false,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('recognizes a YouTube short URL', async () => {
    const res = await analyze({ url: `https://youtu.be/${YT}` });
    expect(res.body).toMatchObject({ success: true, platform: 'youtube', videoId: YT });
  });

  it('recognizes a TikTok URL and reports unavailable metadata honestly with the official link', async () => {
    const res = await analyze({ url: `https://www.tiktok.com/@creator/video/${TT}` });
    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      success: false,
      message: 'Video information is currently unavailable.',
      code: 'METADATA_UNAVAILABLE',
      platform: 'tiktok',
      videoId: TT,
      watchUrl: `https://www.tiktok.com/@creator/video/${TT}`,
      embedUrl: `https://www.tiktok.com/player/v1/${TT}`,
    });
  });

  it('resolves a TikTok share short link through the controlled resolver', async () => {
    const res = await analyze({ url: 'https://vm.tiktok.com/ZMgood1/' });
    expect(res.body).toMatchObject({ platform: 'tiktok', videoId: TT });
  });

  it('returns 422 when a short link cannot be resolved', async () => {
    const res = await analyze({ url: 'https://vm.tiktok.com/ZMbad12/' });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  it('rejects missing URL input', async () => {
    const res = await analyze({});
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, message: 'Please provide a video URL.' });
  });

  it('rejects a non-string URL', async () => {
    const res = await analyze({ url: { href: 'https://youtu.be/x' } });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, message: 'Invalid video URL.' });
  });

  it('rejects malformed URLs', async () => {
    const res = await analyze({ url: 'ht!tp://::nope' });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, message: 'Invalid video URL.' });
  });

  it('rejects unsupported domains', async () => {
    const res = await analyze({ url: 'https://vimeo.com/123456' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: 'This platform is not supported.', code: 'UNSUPPORTED_PLATFORM' });
  });

  it.each([
    ['http://169.254.169.254/latest/meta-data/'],
    ['http://localhost:4000/api/health'],
    ['file:///etc/passwd'],
    [`https://youtube.com.attacker.net/watch?v=${YT}`],
  ])('rejects SSRF attempt %s', async (url) => {
    const res = await analyze({ url });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('GET /api/video/:platform/:videoId', () => {
  it('returns previously processed metadata', async () => {
    const res = await request(app).get(`/api/video/youtube/${YT}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, platform: 'youtube', videoId: YT, metadata: { title: 'Cached test video' } });
  });

  it('returns 404 when nothing has been processed', async () => {
    const res = await request(app).get(`/api/video/tiktok/${TT}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: 'Video information is currently unavailable.' });
  });

  it('rejects unsupported platforms', async () => {
    const res = await request(app).get('/api/video/vimeo/123');
    expect(res.status).toBe(400);
  });

  it('rejects invalid video IDs', async () => {
    const res = await request(app).get('/api/video/youtube/..%2F..%2Fetc');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Invalid video ID.');
  });
});

describe('rate limiting', () => {
  it('returns 429 with a JSON error after the limit is exceeded', async () => {
    const limited = createApp({
      globalLimiter: unlimited,
      videoRouter: createVideoRouter({
        urlValidator: createUrlValidator({ resolveShortLink: fakeResolver }),
        analyzeLimiter: createRateLimiter({ windowMs: 60_000, limit: 2 }),
        services,
      }),
    });
    const body = { url: `https://youtu.be/${YT}` };
    await request(limited).post('/api/video/analyze').send(body).expect(200);
    await request(limited).post('/api/video/analyze').send(body).expect(200);
    const res = await request(limited).post('/api/video/analyze').send(body);
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ success: false, message: 'Too many requests. Please try again later.' });
    expect(res.headers).toHaveProperty('ratelimit-policy');
  });
});
