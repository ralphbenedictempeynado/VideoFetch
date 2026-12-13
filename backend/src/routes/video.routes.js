import { Router } from 'express';
import { createVideoController } from '../controllers/video.controller.js';
import { validateVideoParams, validateVideoUrl } from '../validators/url.validator.js';
import { createAnalyzeLimiter } from '../middleware/rateLimit.middleware.js';
import { optionalAuth } from '../middleware/auth.middleware.js';

/** @param deps test hooks: urlValidator, analyzeLimiter, services ({ youtube, tiktok } fetch overrides) */
export function createVideoRouter({ urlValidator = validateVideoUrl, analyzeLimiter = createAnalyzeLimiter(), services } = {}) {
  const router = Router();
  const { analyze, getVideo } = createVideoController(services);
  router.post('/analyze', analyzeLimiter, optionalAuth, urlValidator, analyze);
  router.get('/:platform/:videoId', validateVideoParams, getVideo);
  return router;
}
