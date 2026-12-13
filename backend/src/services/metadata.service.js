// Metadata orchestration: cache lookup, official API retrieval, persistence.
// Fields the platform does not return stay null; nothing is invented.
import { getPrisma } from '../config/database.js';
import { env } from '../config/environment.js';
import { PLATFORMS } from '../utils/platformDetector.js';
import { fetchYouTubeMetadata } from './youtube.service.js';
import { fetchTikTokOEmbed, queryOwnVideo } from './tiktok.service.js';
import { getAccessToken } from './tiktokAccount.service.js';
import { MetadataUnavailableError } from './errors.js';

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
export function platformLinks(platform, videoId, username) {
  const p = PLATFORMS[platform];
  return {
    watchUrl: p.canonicalUrl(videoId, username),
    embedUrl: p.embedUrl(videoId),
  };
}

async function fetchFromPlatform({ platform, videoId, username, user }, deps) {
  if (platform === 'youtube') {
    return { ...(await fetchYouTubeMetadata(videoId, deps.youtube)), ownedByUser: false };
  }

  // TikTok: public oEmbed first.
  const base = await fetchTikTokOEmbed(videoId, username, deps.tiktok);
  // If the requester linked TikTok, ask the Display API whether this is one of their videos.
  if (user) {
    try {
      const token = await getAccessToken(user.id, deps.tiktok);
      const own = token ? await queryOwnVideo(videoId, token, deps.tiktok) : null;
      if (own) {
        return {
          ...base,
          title: base.title ?? own.title,
          thumbnailUrl: own.thumbnailUrl ?? base.thumbnailUrl,
          duration: own.duration,
          ownedByUser: true,
        };
      }
    } catch (err) {
      if (!(err instanceof MetadataUnavailableError)) throw err;
      // Display API problems should not hide the public oEmbed data.
    }
  }
  return { ...base, ownedByUser: false };
}

/**
 * Returns { metadata, ownedByUser }. Throws VideoNotFoundError / MetadataUnavailableError.
 * Uses cached rows younger than METADATA_CACHE_HOURS unless the user context could add owner data.
 */
export async function getMetadata(detection, deps = {}) {
  const { platform, videoId, username } = detection;
  const prisma = getPrisma();
  const cached = await prisma.video.findUnique({ where: { platform_videoId: { platform, videoId } } });
  const fresh = cached && Date.now() - cached.updatedAt.getTime() < env.metadataCacheHours * 3600 * 1000;
  const wantsOwnerCheck = platform === 'tiktok' && detection.user;

  if (fresh && !wantsOwnerCheck) return { metadata: toMetadata(cached), ownedByUser: false };

  let fetched;
  try {
    fetched = await fetchFromPlatform(detection, deps);
  } catch (err) {
    // Serve stale cache if the platform is temporarily unavailable.
    if (err instanceof MetadataUnavailableError && cached) {
      return { metadata: toMetadata(cached), ownedByUser: false, stale: true };
    }
    throw err;
  }

  const { ownedByUser, ...fields } = fetched;
  const originalUrl = PLATFORMS[platform].canonicalUrl(videoId, username);
  const saved = await prisma.video.upsert({
    where: { platform_videoId: { platform, videoId } },
    create: { platform, videoId, originalUrl, ...fields },
    update: { ...fields, ...(username ? { originalUrl } : {}) },
  });
  return { metadata: toMetadata(saved), ownedByUser };
}
