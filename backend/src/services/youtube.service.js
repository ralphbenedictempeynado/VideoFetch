// YouTube Data API v3 integration (videos.list). Metadata only: no media access.
// Docs: https://developers.google.com/youtube/v3/docs/videos/list
import { env } from '../config/environment.js';
import { fetchJson, parseIsoDuration } from '../utils/http.js';
import { MetadataUnavailableError, VideoNotFoundError } from './errors.js';
import { isVideoId } from '../validators/platforms/youtube.js';

const ENDPOINT = 'https://www.googleapis.com/youtube/v3/videos';

function bestThumbnail(thumbnails = {}) {
  for (const size of ['maxres', 'standard', 'high', 'medium', 'default']) {
    if (thumbnails[size]?.url) return thumbnails[size].url;
  }
  return null;
}

export async function fetchYouTubeMetadata(videoId, { apiKey = env.youtubeApiKey, fetchImpl } = {}) {
  if (!isVideoId(videoId)) throw new VideoNotFoundError();
  if (!apiKey) throw new MetadataUnavailableError('youtube_not_configured');

  const url = new URL(ENDPOINT);
  url.searchParams.set('part', 'snippet,contentDetails,status');
  url.searchParams.set('id', videoId);
  url.searchParams.set('key', apiKey);

  let result;
  try {
    result = await fetchJson(url, { fetchImpl });
  } catch {
    throw new MetadataUnavailableError('youtube_network');
  }

  if (!result.ok) {
    // 403 quotaExceeded / keyInvalid, 400 bad request, 5xx outage. Never echo upstream text (may include key info).
    const reason = result.body?.error?.errors?.[0]?.reason || `http_${result.status}`;
    throw new MetadataUnavailableError(`youtube_${reason}`);
  }

  const item = result.body?.items?.[0];
  // videos.list returns no item for private, deleted or non-existent videos.
  if (!item) throw new VideoNotFoundError();

  const { snippet = {}, contentDetails = {}, status = {} } = item;
  return {
    title: snippet.title ?? null,
    creator: snippet.channelTitle ?? null,
    thumbnailUrl: bestThumbnail(snippet.thumbnails),
    duration: parseIsoDuration(contentDetails.duration),
    embeddable: typeof status.embeddable === 'boolean' ? status.embeddable : null,
  };
}
