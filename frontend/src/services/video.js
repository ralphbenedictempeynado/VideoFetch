import { api, toApiError } from './api.js';

/**
 * Calls POST /api/video/analyze.
 * Resolves to { ok: true, data } or { ok: false, error: { message, status, code, details } } where
 * details may contain platform/videoId/watchUrl/embedUrl for unavailable-metadata responses.
 */
export async function analyzeUrl(url) {
  try {
    const { data } = await api.post('/video/analyze', { url });
    return { ok: true, data };
  } catch (err) {
    const base = toApiError(err);
    const body = err?.response?.data ?? {};
    const details = body.platform && body.videoId
      ? { platform: body.platform, videoId: body.videoId, watchUrl: body.watchUrl, embedUrl: body.embedUrl }
      : null;
    return { ok: false, error: { ...base, code: body.code ?? null, details } };
  }
}
