import { analyzeVideo, getStoredVideo, platformLinks } from '../services/metadata.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

const METADATA_UNAVAILABLE = 'Video information is currently unavailable.';

// POST /api/video/analyze  (req.detection is set by validateVideoUrl)
export async function analyze(req, res, next) {
  try {
    const result = await analyzeVideo(req.detection);
    return sendSuccess(res, {
      platform: result.platform,
      videoId: result.videoId,
      watchUrl: result.watchUrl,
      embedUrl: result.embedUrl,
      metadata: result.metadata,
      ...(result.metadata ? {} : { metadataMessage: METADATA_UNAVAILABLE }),
      // Metadata is never permission to download. Authorized sources are handled in Phase 5.
      downloadAvailable: false,
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/video/:platform/:videoId
export async function getVideo(req, res, next) {
  try {
    const { platform, videoId } = req.params;
    const metadata = await getStoredVideo(platform, videoId);
    if (!metadata) return sendError(res, METADATA_UNAVAILABLE, 404);
    return sendSuccess(res, { platform, videoId, ...platformLinks(platform, videoId), metadata });
  } catch (err) {
    return next(err);
  }
}
