// YouTube URL rules. Hostnames are matched exactly; no suffix or substring matching.

export const PLATFORM = 'youtube';

const WATCH_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);
const SHORT_HOSTS = new Set(['youtu.be']);
const NOCOOKIE_HOSTS = new Set(['www.youtube-nocookie.com', 'youtube-nocookie.com']);

// YouTube video IDs are 11 characters from the URL-safe base64 alphabet.
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export function isVideoId(id) {
  return typeof id === 'string' && VIDEO_ID.test(id);
}

export function matchesHost(hostname) {
  return WATCH_HOSTS.has(hostname) || SHORT_HOSTS.has(hostname) || NOCOOKIE_HOSTS.has(hostname);
}

/**
 * Extract a video ID from an already-parsed URL whose host passed matchesHost().
 * Returns the ID string, or null when the URL is a YouTube URL but not a single video.
 */
export function extractVideoId(url) {
  const segments = url.pathname.split('/').filter(Boolean);

  if (SHORT_HOSTS.has(url.hostname)) {
    // https://youtu.be/VIDEO_ID
    return segments.length === 1 && isVideoId(segments[0]) ? segments[0] : null;
  }

  if (NOCOOKIE_HOSTS.has(url.hostname)) {
    // https://www.youtube-nocookie.com/embed/VIDEO_ID
    return segments.length === 2 && segments[0] === 'embed' && isVideoId(segments[1]) ? segments[1] : null;
  }

  // https://www.youtube.com/watch?v=VIDEO_ID
  if (segments.length === 1 && segments[0] === 'watch') {
    const v = url.searchParams.get('v');
    return isVideoId(v) ? v : null;
  }

  // /shorts/ID, /embed/ID, /live/ID, /v/ID
  if (segments.length === 2 && ['shorts', 'embed', 'live', 'v'].includes(segments[0])) {
    return isVideoId(segments[1]) ? segments[1] : null;
  }

  return null;
}

export function canonicalUrl(videoId) {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function embedUrl(videoId) {
  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}
