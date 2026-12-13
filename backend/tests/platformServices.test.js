// Unit tests for YouTube and TikTok metadata services with a fake fetch.
import { describe, expect, it } from 'vitest';
import { fetchYouTubeMetadata } from '../src/services/youtube.service.js';
import { fetchTikTokOEmbed, queryOwnVideo, buildAuthorizeUrl } from '../src/services/tiktok.service.js';
import { MetadataUnavailableError, VideoNotFoundError } from '../src/services/errors.js';
import { parseIsoDuration } from '../src/utils/http.js';
import { encrypt, decrypt } from '../src/utils/crypto.js';
import { fakeFetch, OEMBED_ENDPOINT, VIDEO_QUERY_ENDPOINT, YT_ENDPOINT, youtubeItem } from './helpers/fakeFetch.js';

const YT = 'dQw4w9WgXcQ';
const TT = '7234567890123456789';

describe('parseIsoDuration', () => {
  it.each([
    ['PT3M33S', 213],
    ['PT1H2M3S', 3723],
    ['PT45S', 45],
    ['P1DT1S', 86401],
    ['P0D', 0],
  ])('%s -> %i', (input, seconds) => expect(parseIsoDuration(input)).toBe(seconds));

  it.each([['P'], ['PT'], ['3:33'], [undefined], ['PT1.5S']])('returns null for %s', (input) => {
    expect(parseIsoDuration(input)).toBeNull();
  });
});

describe('fetchYouTubeMetadata', () => {
  it('maps the official API response', async () => {
    const fetchImpl = fakeFetch({
      [YT_ENDPOINT]: (url) => {
        expect(url.searchParams.get('id')).toBe(YT);
        expect(url.searchParams.get('part')).toBe('snippet,contentDetails,status');
        return { status: 200, body: { items: [youtubeItem(YT)] } };
      },
    });
    await expect(fetchYouTubeMetadata(YT, { apiKey: 'k', fetchImpl })).resolves.toEqual({
      title: 'Official test video',
      creator: 'Test Channel',
      thumbnailUrl: `https://i.ytimg.com/vi/${YT}/hqdefault.jpg`,
      duration: 213,
      embeddable: true,
    });
  });

  it('leaves missing fields null instead of inventing them', async () => {
    const fetchImpl = fakeFetch({
      [YT_ENDPOINT]: () => ({ status: 200, body: { items: [{ id: YT, snippet: {}, contentDetails: {}, status: {} }] } }),
    });
    await expect(fetchYouTubeMetadata(YT, { apiKey: 'k', fetchImpl })).resolves.toEqual({
      title: null,
      creator: null,
      thumbnailUrl: null,
      duration: null,
      embeddable: null,
    });
  });

  it('treats an empty item list as a private or removed video', async () => {
    const fetchImpl = fakeFetch({ [YT_ENDPOINT]: () => ({ status: 200, body: { items: [] } }) });
    await expect(fetchYouTubeMetadata(YT, { apiKey: 'k', fetchImpl })).rejects.toBeInstanceOf(VideoNotFoundError);
  });

  it('reports quota errors as unavailable metadata', async () => {
    const fetchImpl = fakeFetch({
      [YT_ENDPOINT]: () => ({ status: 403, body: { error: { errors: [{ reason: 'quotaExceeded' }] } } }),
    });
    await expect(fetchYouTubeMetadata(YT, { apiKey: 'k', fetchImpl })).rejects.toMatchObject({
      name: 'MetadataUnavailableError',
      reason: 'youtube_quotaExceeded',
    });
  });

  it('reports a missing API key without calling the API', async () => {
    const fetchImpl = fakeFetch({});
    await expect(fetchYouTubeMetadata(YT, { apiKey: '', fetchImpl })).rejects.toMatchObject({
      reason: 'youtube_not_configured',
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports network failures as unavailable metadata', async () => {
    const fetchImpl = fakeFetch({});
    await expect(fetchYouTubeMetadata(YT, { apiKey: 'k', fetchImpl })).rejects.toBeInstanceOf(MetadataUnavailableError);
  });
});

describe('fetchTikTokOEmbed', () => {
  it('sends only a canonical URL rebuilt from the validated ID', async () => {
    const fetchImpl = fakeFetch({
      [OEMBED_ENDPOINT]: (url) => {
        expect(url.searchParams.get('url')).toBe(`https://www.tiktok.com/@creator/video/${TT}`);
        return {
          status: 200,
          body: { title: 'Dance', author_name: 'Creator', thumbnail_url: 'https://p16.tiktokcdn.com/x.jpg' },
        };
      },
    });
    await expect(fetchTikTokOEmbed(TT, 'creator', { fetchImpl })).resolves.toEqual({
      title: 'Dance',
      creator: 'Creator',
      thumbnailUrl: 'https://p16.tiktokcdn.com/x.jpg',
      duration: null,
      embeddable: true,
    });
  });

  it('treats 400/404 as private or removed', async () => {
    const fetchImpl = fakeFetch({ [OEMBED_ENDPOINT]: () => ({ status: 404, body: {} }) });
    await expect(fetchTikTokOEmbed(TT, null, { fetchImpl })).rejects.toBeInstanceOf(VideoNotFoundError);
  });

  it('rejects invalid IDs without any network call', async () => {
    const fetchImpl = fakeFetch({});
    await expect(fetchTikTokOEmbed('../../x', null, { fetchImpl })).rejects.toBeInstanceOf(VideoNotFoundError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('queryOwnVideo (Display API)', () => {
  it('returns the video when it belongs to the user', async () => {
    const fetchImpl = fakeFetch({
      [VIDEO_QUERY_ENDPOINT]: (url, init) => {
        expect(init.headers.Authorization).toBe('Bearer tok');
        expect(JSON.parse(init.body)).toEqual({ filters: { video_ids: [TT] } });
        return {
          status: 200,
          body: { data: { videos: [{ id: TT, title: 'Mine', duration: 31, cover_image_url: 'https://c/x.jpg' }] }, error: { code: 'ok' } },
        };
      },
    });
    await expect(queryOwnVideo(TT, 'tok', { fetchImpl })).resolves.toMatchObject({ title: 'Mine', duration: 31 });
  });

  it('returns null when the video is not the user\'s', async () => {
    const fetchImpl = fakeFetch({
      [VIDEO_QUERY_ENDPOINT]: () => ({ status: 200, body: { data: { videos: [] }, error: { code: 'ok' } } }),
    });
    await expect(queryOwnVideo(TT, 'tok', { fetchImpl })).resolves.toBeNull();
  });
});

describe('OAuth helpers', () => {
  it('builds the Login Kit v2 authorize URL', () => {
    const url = new URL(buildAuthorizeUrl('abc'));
    expect(url.origin + url.pathname).toBe('https://www.tiktok.com/v2/auth/authorize/');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_key: 'test-client-key',
      response_type: 'code',
      scope: 'user.info.basic,video.list',
      redirect_uri: 'http://localhost:4000/api/auth/tiktok/callback',
      state: 'abc',
    });
    expect(url.search).not.toContain('secret');
  });

  it('encrypts tokens at rest with authenticated encryption', () => {
    const enc = encrypt('secret-token');
    expect(enc).not.toContain('secret-token');
    expect(decrypt(enc)).toBe('secret-token');
    const [iv, tag, data] = enc.split('.');
    const tampered = `${iv}.${tag}.${data.slice(0, -2)}AA`;
    expect(() => decrypt(tampered)).toThrow();
  });
});
