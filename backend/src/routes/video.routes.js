import { Router } from 'express';
import { createVideoController } from '../controllers/video.controller.js';
import { validateVideoParams, validateVideoUrl } from '../validators/url.validator.js';
import { createAnalyzeLimiter } from '../middleware/rateLimit.middleware.js';

/** @param deps test hooks: analyzeLimiter, services ({ youtube: { fetchImpl, apiKey } }) */
export function createVideoRouter({ analyzeLimiter = createAnalyzeLimiter(), services } = {}) {
  const router = Router();
  const { analyze, getVideo } = createVideoController(services);
  router.post('/analyze', analyzeLimiter, validateVideoUrl, analyze);
  router.get('/:platform/:videoId', validateVideoParams, getVideo);
  return router;
}
