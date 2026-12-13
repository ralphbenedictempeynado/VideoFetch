// TikTok URL rules. Hostnames are matched exactly; no suffix or substring matching.

export const PLATFORM = 'tiktok';

const VIDEO_HOSTS = new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com']);
// Official share short-link hosts. These never contain the video ID and must be resolved.
const SHORT_HOSTS = new Set(['vm.tiktok.com', 'vt.tiktok.com']);

// TikTok video IDs are long numeric strings (currently 19 digits).
const VIDEO_ID = /^\d{15,25}$/;
// TikTok usernames: letters, digits, underscore and period, up to 24 chars.
const USERNAME = /^@[A-Za-z0-9_.]{1,24}$/;
const SHORT_CODE = /^[A-Za-z0-9]{5,16}$/;

export function isVideoId(id) {
  return typeof id === 'string' && VIDEO_ID.test(id);
}

export function matchesHost(hostname) {
  return VIDEO_HOSTS.has(hostname) || SHORT_HOSTS.has(hostname);
}

/** True for share links that need resolving: vm.tiktok.com/CODE, vt.tiktok.com/CODE, www.tiktok.com/t/CODE */
export function isShortLink(url) {
  const segments = url.pathname.split('/').filter(Boolean);
  if (SHORT_HOSTS.has(url.hostname)) {
    return segments.length === 1 && SHORT_CODE.test(segments[0]);
  }
  if (VIDEO_HOSTS.has(url.hostname)) {
    return segments.length === 2 && segments[0] === 't' && SHORT_CODE.test(segments[1]);
  }
  return false;
}

/** Extract the numeric video ID from https://www.tiktok.com/@user/video/ID (or /embed/v2/ID). */
export function extractVideoId(url) {
  if (!VIDEO_HOSTS.has(url.hostname)) return null;
  const segments = url.pathname.split('/').filter(Boolean);

  if (segments.length === 3 && USERNAME.test(segments[0]) && segments[1] === 'video') {
    return isVideoId(segments[2]) ? segments[2] : null;
  }
  if (segments.length === 3 && segments[0] === 'embed' && segments[1] === 'v2') {
    return isVideoId(segments[2]) ? segments[2] : null;
  }
  return null;
}

export function extractUsername(url) {
  const first = url.pathname.split('/').filter(Boolean)[0];
  return first && USERNAME.test(first) ? first.slice(1) : null;
}

export function canonicalUrl(videoId, username) {
  return username
    ? `https://www.tiktok.com/@${username}/video/${videoId}`
    : `https://www.tiktok.com/embed/v2/${videoId}`;
}

// Official TikTok Embed Player (https://developers.tiktok.com/doc/embed-player).
export function embedUrl(videoId) {
  return `https://www.tiktok.com/player/v1/${videoId}`;
}
