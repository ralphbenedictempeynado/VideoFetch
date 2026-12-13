// TikTok integrations:
//  * oEmbed (public, no auth) for title / creator / thumbnail of public videos.
//    Docs: https://developers.tiktok.com/doc/embed-videos
//  * Display API v2 /video/query/ for videos owned by a user who linked their account through
//    Login Kit (adds duration and an official embed link). Docs:
//    https://developers.tiktok.com/doc/tiktok-api-v2-video-query
//  * Login Kit OAuth v2 token exchange / refresh / revoke.
//    Docs: https://developers.tiktok.com/doc/oauth-user-access-token-management
import { env } from '../config/environment.js';
import { fetchJson } from '../utils/http.js';
import { MetadataUnavailableError, VideoNotFoundError } from './errors.js';
import { canonicalUrl, isVideoId } from '../validators/platforms/tiktok.js';

const OEMBED_ENDPOINT = 'https://www.tiktok.com/oembed';
export const AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
const REVOKE_URL = 'https://open.tiktokapis.com/v2/oauth/revoke/';
const VIDEO_QUERY_URL = 'https://open.tiktokapis.com/v2/video/query/';

export const TIKTOK_SCOPES = ['user.info.basic', 'video.list'];

export async function fetchTikTokOEmbed(videoId, username, { fetchImpl } = {}) {
  if (!isVideoId(videoId)) throw new VideoNotFoundError();
  const url = new URL(OEMBED_ENDPOINT);
  // Only a canonical URL rebuilt from the validated ID is ever sent.
  url.searchParams.set('url', canonicalUrl(videoId, username));

  let result;
  try {
    result = await fetchJson(url, { fetchImpl });
  } catch {
    throw new MetadataUnavailableError('tiktok_network');
  }
  // oEmbed answers 400/404 for removed, private or invalid videos.
  if (result.status === 400 || result.status === 404) throw new VideoNotFoundError();
  if (!result.ok || !result.body) throw new MetadataUnavailableError(`tiktok_http_${result.status}`);

  const b = result.body;
  return {
    title: typeof b.title === 'string' && b.title.trim() ? b.title : null,
    creator: b.author_name ?? b.author_unique_id ?? null,
    thumbnailUrl: b.thumbnail_url ?? null,
    // oEmbed does not provide duration; leave null rather than guessing.
    duration: null,
    embeddable: true,
  };
}

/** Display API: returns the video only if it belongs to the authorized user, else null. */
export async function queryOwnVideo(videoId, accessToken, { fetchImpl } = {}) {
  const url = new URL(VIDEO_QUERY_URL);
  url.searchParams.set('fields', 'id,title,video_description,duration,cover_image_url,embed_link,share_url');
  let result;
  try {
    result = await fetchJson(url, {
      fetchImpl,
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters: { video_ids: [videoId] } }),
    });
  } catch {
    throw new MetadataUnavailableError('tiktok_display_network');
  }
  if (!result.ok || result.body?.error?.code !== 'ok') {
    throw new MetadataUnavailableError(`tiktok_display_${result.body?.error?.code || result.status}`);
  }
  const video = result.body?.data?.videos?.find((v) => v.id === videoId);
  if (!video) return null;
  return {
    title: video.title || video.video_description || null,
    duration: Number.isInteger(video.duration) ? video.duration : null,
    thumbnailUrl: video.cover_image_url ?? null,
    embedLink: video.embed_link ?? null,
    shareUrl: video.share_url ?? null,
  };
}

export function buildAuthorizeUrl(state) {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('client_key', env.tiktok.clientKey);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', TIKTOK_SCOPES.join(','));
  url.searchParams.set('redirect_uri', env.tiktok.redirectUri);
  url.searchParams.set('state', state);
  return url.toString();
}

async function tokenRequest(params, { fetchImpl } = {}) {
  const body = new URLSearchParams({
    client_key: env.tiktok.clientKey,
    client_secret: env.tiktok.clientSecret,
    ...params,
  });
  const result = await fetchJson(TOKEN_URL, {
    fetchImpl,
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' },
    body,
  });
  const t = result.body;
  if (!result.ok || !t?.access_token || !t?.open_id) {
    throw new MetadataUnavailableError(`tiktok_token_${t?.error || result.status}`);
  }
  return {
    openId: t.open_id,
    scope: t.scope ?? '',
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    expiresIn: Number(t.expires_in) || 0,
    refreshExpiresIn: Number(t.refresh_expires_in) || 0,
  };
}

export function exchangeCode(code, opts) {
  return tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: env.tiktok.redirectUri }, opts);
}

export function refreshAccessToken(refreshToken, opts) {
  return tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken }, opts);
}

export async function revokeToken(accessToken, { fetchImpl } = {}) {
  try {
    await fetchJson(REVOKE_URL, {
      fetchImpl,
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key: env.tiktok.clientKey,
        client_secret: env.tiktok.clientSecret,
        token: accessToken,
      }),
    });
  } catch {
    // Best effort: local tokens are deleted regardless.
  }
}
