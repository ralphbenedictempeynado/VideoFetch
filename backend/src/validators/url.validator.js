// Express middleware: validates `req.body.url`, detects platform and attaches the result to req.detection.
import { DetectionError, detectPlatform, isSupportedPlatform, PLATFORMS } from '../utils/platformDetector.js';
import { ApiError } from '../utils/response.js';

const MESSAGES = {
  [DetectionError.MISSING]: 'Please provide a video URL.',
  [DetectionError.MALFORMED]: 'Invalid video URL.',
  [DetectionError.UNSUPPORTED_SCHEME]: 'Invalid video URL.',
  [DetectionError.UNSUPPORTED_PLATFORM]: 'This platform is not supported.',
  [DetectionError.INVALID_VIDEO_URL]: 'Invalid video URL.',
};

export function validateVideoUrl(req, res, next) {
  const raw = req.body?.url;
  if (raw !== undefined && typeof raw !== 'string') {
    return next(new ApiError(400, 'Invalid video URL.', { code: DetectionError.MALFORMED }));
  }
  const detection = detectPlatform(raw);
  if (!detection.ok) {
    return next(new ApiError(400, MESSAGES[detection.error], { code: detection.error }));
  }
  req.detection = { platform: detection.platform, videoId: detection.videoId, inputUrl: detection.url.href };
  return next();
}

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
