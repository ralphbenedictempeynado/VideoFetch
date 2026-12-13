import { Router } from 'express';
import { createDownloadController } from '../controllers/download.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { createRateLimiter } from '../middleware/rateLimit.middleware.js';

export function createDownloadRouter({ services, uploadLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, limit: 20 }) } = {}) {
  const router = Router();
  const c = createDownloadController(services);
  router.post('/upload', requireAuth, uploadLimiter, c.upload);
  router.get('/mine', requireAuth, c.mine);
  router.post('/request', requireAuth, c.request);
  router.get('/:downloadId', c.retrieve);
  router.delete('/:downloadId', requireAuth, c.remove);
  return router;
}
