import * as auth from '../services/auth.service.js';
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
    return sendSuccess(res, { user: auth.publicUser(req.user) });
  } catch (err) {
    return next(err);
  }
}
