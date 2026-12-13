// Controlled resolver for official TikTok share short links (vm.tiktok.com, vt.tiktok.com, tiktok.com/t/...).
//
// SSRF safety:
//  * Only URLs already accepted by platformDetector as TikTok short links are resolved.
//  * Redirects are never followed automatically. Each Location is parsed and must be an
//    allowlisted TikTok host over HTTPS before the next hop is requested.
//  * Max 3 hops, short timeout, response bodies are discarded, nothing is returned to the client
//    except the extracted numeric video ID.
import { detectPlatform } from '../utils/platformDetector.js';
import * as tiktok from '../validators/platforms/tiktok.js';

const MAX_HOPS = 3;
const TIMEOUT_MS = 5000;

export class ShortLinkError extends Error {}

export async function resolveTikTokShortLink(url, { fetchImpl = globalThis.fetch } = {}) {
  let current = url;

  for (let hop = 0; hop < MAX_HOPS; hop += 1) {
    if (current.protocol !== 'https:' || !tiktok.matchesHost(current.hostname)) {
      throw new ShortLinkError('Short link redirected outside TikTok.');
    }

    const res = await fetchImpl(current.href, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'VideoFetch/1.0 (+link-resolver)' },
    });

    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) {
      throw new ShortLinkError('Short link did not resolve to a video.');
    }

    let next;
    try {
      next = new URL(location, current);
    } catch {
      throw new ShortLinkError('Short link returned an invalid redirect.');
    }

    const detection = detectPlatform(next.href);
    if (!detection.ok || detection.platform !== 'tiktok') {
      throw new ShortLinkError('Short link redirected outside TikTok.');
    }
    if (next.protocol !== 'https:') {
      throw new ShortLinkError('Short link redirected to an insecure URL.');
    }
    if (!detection.needsResolution) {
      return {
        videoId: detection.videoId,
        username: tiktok.extractUsername(detection.url),
      };
    }
    current = detection.url;
  }

  throw new ShortLinkError('Short link has too many redirects.');
}
