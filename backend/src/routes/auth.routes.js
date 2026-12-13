import { Router } from 'express';
import * as ctrl from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { createRateLimiter } from '../middleware/rateLimit.middleware.js';

export function createAuthRouter({ credentialLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 10 }), tiktokOpts } = {}) {
  const router = Router();
  // Strict limits on credential endpoints to slow brute force.
  router.post('/register', credentialLimiter, ctrl.register);
  router.post('/login', credentialLimiter, ctrl.login);
  router.post('/logout', requireAuth, ctrl.logout);
  router.get('/profile', requireAuth, ctrl.profile);
  router.post('/tiktok/connect', requireAuth, ctrl.tiktokConnect);
  router.get('/tiktok/callback', ctrl.createTikTokCallback(tiktokOpts));
  router.delete('/tiktok', requireAuth, ctrl.tiktokDisconnect);
  return router;
}
