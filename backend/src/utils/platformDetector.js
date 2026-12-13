// Parses an untrusted URL string and decides whether it is a supported, safe platform URL.
// Pure and synchronous: performs no network access. Short links are flagged for the resolver.
import * as youtube from '../validators/platforms/youtube.js';
import * as tiktok from '../validators/platforms/tiktok.js';

export const PLATFORMS = Object.freeze({ youtube, tiktok });
export const MAX_URL_LENGTH = 2048;

export const DetectionError = Object.freeze({
  MISSING: 'MISSING',
  MALFORMED: 'MALFORMED',
  UNSUPPORTED_SCHEME: 'UNSUPPORTED_SCHEME',
  UNSUPPORTED_PLATFORM: 'UNSUPPORTED_PLATFORM',
  INVALID_VIDEO_URL: 'INVALID_VIDEO_URL',
});

/**
 * Parse a raw string into a WHATWG URL, applying structural safety rules.
 * Returns { url } or { error }.
 */
export function parseUrl(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return { error: DetectionError.MISSING };
  const input = raw.trim();
  if (input.length > MAX_URL_LENGTH) return { error: DetectionError.MALFORMED };
  // Reject control characters and whitespace inside the URL.
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f]/.test(input)) return { error: DetectionError.MALFORMED };

  let url;
  try {
    // Allow users to paste "youtube.com/watch?v=..." without a scheme.
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(input) ? input : `https://${input}`;
    url = new URL(withScheme);
  } catch {
    return { error: DetectionError.MALFORMED };
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { error: DetectionError.UNSUPPORTED_SCHEME };
  }
  // Credentials (https://user:pass@host) are a classic host-confusion trick.
  if (url.username || url.password) return { error: DetectionError.MALFORMED };
  // Hostname must look like a real DNS name (letters, digits, hyphens, dots; at least one dot).
  // IP literals are accepted structurally here and rejected later as unsupported platforms.
  if (!/^(?:[a-z0-9-]+\.)+[a-z0-9-]+\.?$/.test(url.hostname) && !url.hostname.startsWith('[')) {
    return { error: DetectionError.MALFORMED };
  }
  // Only default ports are accepted.
  if (url.port !== '') return { error: DetectionError.UNSUPPORTED_PLATFORM };

  return { url };
}

/**
 * Detect platform and video ID.
 * Returns one of:
 *   { ok: true, platform, videoId, url, needsResolution: false }
 *   { ok: true, platform: 'tiktok', videoId: null, url, needsResolution: true }   (TikTok short link)
 *   { ok: false, error }
 */
export function detectPlatform(raw) {
  const parsed = parseUrl(raw);
  if (parsed.error) return { ok: false, error: parsed.error };
  const { url } = parsed;

  // WHATWG URL lowercases and punycodes the hostname; strip a single trailing dot (FQDN form).
  const hostname = url.hostname.endsWith('.') ? url.hostname.slice(0, -1) : url.hostname;
  const normalized = new URL(url.href);
  normalized.hostname = hostname;

  if (youtube.matchesHost(hostname)) {
    const videoId = youtube.extractVideoId(normalized);
    if (!videoId) return { ok: false, error: DetectionError.INVALID_VIDEO_URL, platform: 'youtube' };
    return { ok: true, platform: 'youtube', videoId, url: normalized, needsResolution: false };
  }

  if (tiktok.matchesHost(hostname)) {
    if (tiktok.isShortLink(normalized)) {
      return { ok: true, platform: 'tiktok', videoId: null, url: normalized, needsResolution: true };
    }
    const videoId = tiktok.extractVideoId(normalized);
    if (!videoId) return { ok: false, error: DetectionError.INVALID_VIDEO_URL, platform: 'tiktok' };
    return { ok: true, platform: 'tiktok', videoId, url: normalized, needsResolution: false };
  }

  return { ok: false, error: DetectionError.UNSUPPORTED_PLATFORM };
}

export function isSupportedPlatform(name) {
  return Object.hasOwn(PLATFORMS, name);
}
