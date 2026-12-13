// Integration tests: /api/video/analyze with official API retrieval (fake fetch) and DB caching.
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createVideoRouter } from '../src/routes/video.routes.js';
import { createRateLimiter } from '../src/middleware/rateLimit.middleware.js';
import { disconnectDatabase, getPrisma } from '../src/config/database.js';
import { fakeFetch, YT_ENDPOINT, youtubeItem } from './helpers/fakeFetch.js';

const YT = 'metaTest001';
const YT_PRIVATE = 'metaPrivate';
const prisma = getPrisma();

let ytStatus;
const fetchImpl = fakeFetch({
  [YT_ENDPOINT]: (url) => {
    if (ytStatus !== 200) return { status: ytStatus, body: { error: { errors: [{ reason: 'backendError' }] } } };
    const id = url.searchParams.get('id');
    return { status: 200, body: { items: id === YT_PRIVATE ? [] : [youtubeItem(id)] } };
  },
});

const unlimited = createRateLimiter({ limit: 10_000 });
const app = createApp({
  globalLimiter: unlimited,
  videoRouter: createVideoRouter({ analyzeLimiter: unlimited, services: { youtube: { fetchImpl } } }),
});

const ids = [YT, YT_PRIVATE];
beforeEach(async () => {
  ytStatus = 200;
  fetchImpl.mockClear();
  await prisma.video.deleteMany({ where: { videoId: { in: ids } } });
});
afterAll(async () => {
  await prisma.video.deleteMany({ where: { videoId: { in: ids } } });
  await disconnectDatabase();
});

const analyze = (url) => request(app).post('/api/video/analyze').send({ url });

describe('metadata retrieval', () => {
  it('fetches YouTube metadata from the Data API and stores it', async () => {
    const res = await analyze(`https://youtu.be/${YT}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      platform: 'youtube',
      videoId: YT,
      metadata: { title: 'Official test video', creator: 'Test Channel', duration: 213, embeddable: true },
      downloadAvailable: false,
    });
    const row = await prisma.video.findUnique({ where: { platform_videoId: { platform: 'youtube', videoId: YT } } });
    expect(row).toMatchObject({ title: 'Official test video', originalUrl: `https://www.youtube.com/watch?v=${YT}` });
  });

  it('serves the second request from cache', async () => {
    await analyze(`https://youtu.be/${YT}`);
    await analyze(`https://www.youtube.com/watch?v=${YT}`);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('returns 404 for private or removed videos, with the official link', async () => {
    const res = await analyze(`https://www.youtube.com/watch?v=${YT_PRIVATE}`);
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      success: false,
      message: 'This video is private, removed, or does not exist.',
      code: 'VIDEO_UNAVAILABLE',
      watchUrl: `https://www.youtube.com/watch?v=${YT_PRIVATE}`,
    });
  });

  it('returns 503 when the platform API fails and nothing is cached', async () => {
    ytStatus = 503;
    const res = await analyze(`https://youtu.be/${YT}`);
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ success: false, message: 'Video information is currently unavailable.' });
  });

  it('serves stale cache when the platform API fails', async () => {
    await analyze(`https://youtu.be/${YT}`);
    await prisma.$executeRaw`UPDATE "Video" SET "updatedAt" = NOW() - INTERVAL '3 days' WHERE "videoId" = ${YT}`;
    ytStatus = 503;
    const res = await analyze(`https://youtu.be/${YT}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, metadataStale: true, metadata: { title: 'Official test video' } });
  });

  it('never marks a video as downloadable just because metadata exists', async () => {
    const res = await analyze(`https://youtu.be/${YT}`);
    expect(res.body.metadata).not.toBeNull();
    expect(res.body.downloadAvailable).toBe(false);
  });
});
