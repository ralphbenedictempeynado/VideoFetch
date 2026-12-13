// Route-based fake for fetch(). Each handler receives (url: URL, init) and returns { status, body }.
import { vi } from 'vitest';

export function jsonResponse(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => {
      if (body === undefined) throw new SyntaxError('no body');
      return body;
    },
  };
}

export function fakeFetch(routes) {
  return vi.fn(async (input, init = {}) => {
    const url = new URL(String(input));
    const key = `${(init.method || 'GET').toUpperCase()} ${url.origin}${url.pathname}`;
    const handler = routes[key];
    if (!handler) throw new TypeError(`fetch failed: no fake route for ${key}`);
    const { status, body } = await handler(url, init);
    return jsonResponse(status, body);
  });
}

export const YT_ENDPOINT = 'GET https://www.googleapis.com/youtube/v3/videos';
export const OEMBED_ENDPOINT = 'GET https://www.tiktok.com/oembed';
export const TOKEN_ENDPOINT = 'POST https://open.tiktokapis.com/v2/oauth/token/';
export const VIDEO_QUERY_ENDPOINT = 'POST https://open.tiktokapis.com/v2/video/query/';
export const REVOKE_ENDPOINT = 'POST https://open.tiktokapis.com/v2/oauth/revoke/';

export function youtubeItem(id, overrides = {}) {
  return {
    id,
    snippet: {
      title: 'Official test video',
      channelTitle: 'Test Channel',
      thumbnails: { high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } },
      ...overrides.snippet,
    },
    contentDetails: { duration: 'PT3M33S', ...overrides.contentDetails },
    status: { embeddable: true, privacyStatus: 'public', ...overrides.status },
  };
}
