import { getMetadata, getStoredVideo, platformLinks } from '../services/metadata.service.js';
import { MetadataUnavailableError, VideoNotFoundError } from '../services/errors.js';
import { sendError, sendSuccess } from '../utils/response.js';

const METADATA_UNAVAILABLE = 'Video information is currently unavailable.';

export function createVideoController(deps = {}) {
  // POST /api/video/analyze  (req.detection is set by validateVideoUrl)
  async function analyze(req, res, next) {
    const { platform, videoId, username } = req.detection;
    const links = platformLinks(platform, videoId, username);
    try {
      const { metadata, ownedByUser, stale } = await getMetadata({ ...req.detection, user: req.user }, deps);
      return sendSuccess(res, {
        platform,
        videoId,
        ...links,
        metadata,
        ...(stale ? { metadataStale: true } : {}),
        ownedByUser,
        // Metadata is never permission to download. Authorized sources are checked in the download module.
        downloadAvailable: false,
      });
    } catch (err) {
      // Platform and links are still returned so the UI can offer the official viewing option.
      if (err instanceof VideoNotFoundError) {
        return sendError(res, err.message, 404, { code: 'VIDEO_UNAVAILABLE', platform, videoId, ...links });
      }
      if (err instanceof MetadataUnavailableError) {
        if (process.env.NODE_ENV !== 'test') console.warn(`[metadata] ${platform}/${videoId}: ${err.reason}`);
        return sendError(res, METADATA_UNAVAILABLE, 503, { code: 'METADATA_UNAVAILABLE', platform, videoId, ...links });
      }
      return next(err);
    }
  }

  // GET /api/video/:platform/:videoId
  async function getVideo(req, res, next) {
    try {
      const { platform, videoId } = req.params;
      const metadata = await getStoredVideo(platform, videoId);
      if (!metadata) return sendError(res, METADATA_UNAVAILABLE, 404);
      return sendSuccess(res, { platform, videoId, ...platformLinks(platform, videoId), metadata });
    } catch (err) {
      return next(err);
    }
  }

  return { analyze, getVideo };
}
