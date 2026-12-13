// Minimal JSON HTTP client for calls to fixed, official API endpoints.
// Never used with user-supplied URLs: callers build URLs from constants plus validated IDs.

export class UpstreamError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.name = 'UpstreamError';
    this.status = status;
    this.code = code;
  }
}

const TIMEOUT_MS = 8000;

export async function fetchJson(url, { fetchImpl = globalThis.fetch, timeoutMs = TIMEOUT_MS, ...init } = {}) {
  let res;
  try {
    res = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(timeoutMs), ...init });
  } catch (err) {
    throw new UpstreamError(err?.name === 'TimeoutError' ? 'Upstream request timed out.' : 'Upstream request failed.');
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    // Non-JSON body; leave as null.
  }
  return { status: res.status, ok: res.ok, body };
}

/** Parse an ISO 8601 duration (e.g. PT1H2M3S, P1DT2H) into seconds. Returns null if unparseable. */
export function parseIsoDuration(value) {
  if (typeof value !== 'string') return null;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value);
  if (!m || value === 'P' || value === 'PT') return null;
  const [, d = 0, h = 0, min = 0, s = 0] = m.map((x) => (x === undefined ? 0 : Number(x)));
  return d * 86400 + h * 3600 + min * 60 + s;
}
