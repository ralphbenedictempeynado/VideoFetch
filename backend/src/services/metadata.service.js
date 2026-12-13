// Metadata orchestration: cache lookup, official API retrieval, persistence.
// Fields the platform does not return stay null; nothing is invented.
import { getPrisma } from '../config/database.js';
import { env } from '../config/environment.js';
import { PLATFORMS } from '../utils/platformDetector.js';
import { fetchYouTubeMetadata } from './youtube.service.js';
import { MetadataUnavailableError } from './errors.js';

const FETCHERS = {
  youtube: (videoId, deps) => fetchYouTubeMetadata(videoId, deps.youtube),
};

function toMetadata(video) {
  return {
    title: video.title,
    creator: video.creator,
    thumbnailUrl: video.thumbnailUrl,
    duration: video.duration,
    embeddable: video.embeddable,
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
export function platformLinks(platform, videoId) {
  const p = PLATFORMS[platform];
  return {
    watchUrl: p.canonicalUrl(videoId),
    embedUrl: p.embedUrl(videoId),
  };
}

/**
 * Returns { metadata, stale? }. Throws VideoNotFoundError / MetadataUnavailableError.
 * Uses cached rows younger than METADATA_CACHE_HOURS.
 */
export async function getMetadata({ platform, videoId }, deps = {}) {
  const prisma = getPrisma();
  const cached = await prisma.video.findUnique({ where: { platform_videoId: { platform, videoId } } });
  const fresh = cached && Date.now() - cached.updatedAt.getTime() < env.metadataCacheHours * 3600 * 1000;
  if (fresh) return { metadata: toMetadata(cached) };

  let fields;
  try {
    fields = await FETCHERS[platform](videoId, deps);
  } catch (err) {
    // Serve stale cache if the platform is temporarily unavailable.
    if (err instanceof MetadataUnavailableError && cached) {
      return { metadata: toMetadata(cached), stale: true };
    }
    throw err;
  }

  const originalUrl = PLATFORMS[platform].canonicalUrl(videoId);
  const saved = await prisma.video.upsert({
    where: { platform_videoId: { platform, videoId } },
    create: { platform, videoId, originalUrl, ...fields },
    update: fields,
  });
  return { metadata: toMetadata(saved) };
}
