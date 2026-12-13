// Metadata orchestration. Phase 2: cache lookup only. Phase 3 adds official API retrieval
// (youtube.service / tiktok.service) and persists results to the Video table.
import { getPrisma } from '../config/database.js';
import { PLATFORMS } from '../utils/platformDetector.js';

function toMetadata(video) {
  return {
    title: video.title,
    creator: video.creator,
    thumbnailUrl: video.thumbnailUrl,
    duration: video.duration,
    originalUrl: video.originalUrl,
    retrievedAt: video.updatedAt.toISOString(),
  };
}

export async function getStoredVideo(platform, videoId) {
  const video = await getPrisma().video.findUnique({
    where: { platform_videoId: { platform, videoId } },
  });
  return video ? toMetadata(video) : null;
}

/** Links derived only from the validated ID. These are official platform URLs, not fetched data. */
export function platformLinks(platform, videoId, username) {
  const p = PLATFORMS[platform];
  return {
    watchUrl: p.canonicalUrl(videoId, username),
    embedUrl: p.embedUrl(videoId),
  };
}

export async function analyzeVideo({ platform, videoId, username }) {
  const metadata = await getStoredVideo(platform, videoId);
  return {
    platform,
    videoId,
    ...platformLinks(platform, videoId, username),
    metadata,
  };
}
