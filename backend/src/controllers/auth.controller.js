import * as auth from '../services/auth.service.js';
import * as tiktokAccounts from '../services/tiktokAccount.service.js';
import { env } from '../config/environment.js';
import { sendSuccess } from '../utils/response.js';

export async function register(req, res, next) {
  try {
    const { user, token } = await auth.register(req.body ?? {});
    return sendSuccess(res, { user: auth.publicUser(user), token }, 201);
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { user, token } = await auth.login(req.body ?? {});
    return sendSuccess(res, { user: auth.publicUser(user), token });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    await auth.logout(req.user.id);
    return sendSuccess(res, { message: 'Logged out.' });
  } catch (err) {
    return next(err);
  }
}

export async function profile(req, res, next) {
  try {
    const tiktok = await tiktokAccounts.getLinkStatus(req.user.id);
    return sendSuccess(res, { user: auth.publicUser(req.user), tiktok });
  } catch (err) {
    return next(err);
  }
}

// POST /api/auth/tiktok/connect -> { authorizeUrl }. The browser then navigates to TikTok.
export async function tiktokConnect(req, res, next) {
  try {
    const authorizeUrl = await tiktokAccounts.startLink(req.user.id);
    return sendSuccess(res, { authorizeUrl });
  } catch (err) {
    return next(err);
  }
}

// GET /api/auth/tiktok/callback?code&state  (TikTok redirects the browser here)
export function createTikTokCallback(opts) {
  return async function tiktokCallback(req, res) {
    const target = new URL('/account', env.frontendUrl);
    try {
      if (req.query.error) throw new Error('denied');
      await tiktokAccounts.completeLink({ state: req.query.state, code: req.query.code }, opts);
      target.searchParams.set('tiktok', 'connected');
    } catch {
      target.searchParams.set('tiktok', 'error');
    }
    return res.redirect(303, target.toString());
  };
}

export async function tiktokDisconnect(req, res, next) {
  try {
    await tiktokAccounts.unlink(req.user.id);
    return sendSuccess(res, { message: 'TikTok account disconnected.' });
  } catch (err) {
    return next(err);
  }
}
