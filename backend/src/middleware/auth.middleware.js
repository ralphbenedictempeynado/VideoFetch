// JWT authentication via `Authorization: Bearer <token>`.
import { userFromToken } from '../services/auth.service.js';
import { ApiError } from '../utils/response.js';

function bearer(req) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

export async function requireAuth(req, res, next) {
  try {
    const token = bearer(req);
    const user = token ? await userFromToken(token) : null;
    if (!user) throw new ApiError(401, 'Authentication required.');
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

/** Attaches req.user when a valid token is present; never rejects. */
export async function optionalAuth(req, res, next) {
  try {
    const token = bearer(req);
    req.user = token ? await userFromToken(token) : null;
    return next();
  } catch (err) {
    return next(err);
  }
}
