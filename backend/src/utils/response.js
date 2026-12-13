// Consistent JSON response helpers. Every API response has a boolean `success`.

export function sendSuccess(res, payload = {}, status = 200) {
  return res.status(status).json({ success: true, ...payload });
}

export function sendError(res, message, status = 400, extra = {}) {
  return res.status(status).json({ success: false, message, ...extra });
}

// Operational error with a safe, user-facing message and HTTP status.
export class ApiError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.extra = extra;
    this.expose = true;
  }
}
