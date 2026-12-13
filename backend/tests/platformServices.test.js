// Unit tests for the YouTube metadata service with a fake fetch.
import { describe, expect, it } from 'vitest';
import { fetchYouTubeMetadata } from '../src/services/youtube.service.js';
import { MetadataUnavailableError, VideoNotFoundError } from '../src/services/errors.js';
import { parseIsoDuration } from '../src/utils/http.js';
import { fakeFetch, YT_ENDPOINT, youtubeItem } from './helpers/fakeFetch.js';

const YT = 'dQw4w9WgXcQ';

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
