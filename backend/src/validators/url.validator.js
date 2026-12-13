// Express middleware: validates `req.body.url`, detects platform and attaches the result to req.detection.
// Resolves TikTok share short links through the controlled resolver.
import { DetectionError, detectPlatform } from '../utils/platformDetector.js';
import * as tiktok from './platforms/tiktok.js';
import { resolveTikTokShortLink, ShortLinkError } from '../services/tiktokShortLink.service.js';
import { ApiError } from '../utils/response.js';
import { PLATFORMS, isSupportedPlatform } from '../utils/platformDetector.js';

const MESSAGES = {
  [DetectionError.MISSING]: 'Please provide a video URL.',
  [DetectionError.MALFORMED]: 'Invalid video URL.',
  [DetectionError.UNSUPPORTED_SCHEME]: 'Invalid video URL.',
  [DetectionError.UNSUPPORTED_PLATFORM]: 'This platform is not supported.',
  [DetectionError.INVALID_VIDEO_URL]: 'Invalid video URL.',
};

export function createUrlValidator({ resolveShortLink = resolveTikTokShortLink } = {}) {
  return async function validateVideoUrl(req, res, next) {
    try {
      const raw = req.body?.url;
      if (raw !== undefined && typeof raw !== 'string') {
        throw new ApiError(400, 'Invalid video URL.', { code: DetectionError.MALFORMED });
      }

      const detection = detectPlatform(raw);
      if (!detection.ok) {
        throw new ApiError(400, MESSAGES[detection.error], { code: detection.error });
      }

      let { videoId } = detection;
      let username = detection.platform === 'tiktok' ? null : undefined;

      if (detection.needsResolution) {
        try {
          ({ videoId, username } = await resolveShortLink(detection.url));
        } catch (err) {
          if (err instanceof ShortLinkError || err?.name === 'TimeoutError' || err?.name === 'TypeError') {
            throw new ApiError(422, 'This TikTok short link could not be resolved. Paste the full video URL instead.', {
              code: 'SHORT_LINK_UNRESOLVED',
            });
          }
          throw err;
        }
      } else if (detection.platform === 'tiktok') {
        username = tiktok.extractUsername(detection.url);
      }

      req.detection = { platform: detection.platform, videoId, username, inputUrl: detection.url.href };
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export const validateVideoUrl = createUrlValidator();

// Validates :platform and :videoId route params against the same per-platform rules.
export function validateVideoParams(req, res, next) {
  const { platform, videoId } = req.params;
  if (!isSupportedPlatform(platform)) {
    return next(new ApiError(400, 'This platform is not supported.', { code: DetectionError.UNSUPPORTED_PLATFORM }));
  }
  if (!PLATFORMS[platform].isVideoId(videoId)) {
    return next(new ApiError(400, 'Invalid video ID.', { code: 'INVALID_VIDEO_ID' }));
  }
  return next();
}
