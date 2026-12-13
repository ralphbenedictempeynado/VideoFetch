import { Router } from 'express';
import { analyze, getVideo } from '../controllers/video.controller.js';
import { validateVideoParams, validateVideoUrl } from '../validators/url.validator.js';
import { createAnalyzeLimiter } from '../middleware/rateLimit.middleware.js';

export function createVideoRouter({ urlValidator = validateVideoUrl, analyzeLimiter = createAnalyzeLimiter() } = {}) {
  const router = Router();
  router.post('/analyze', analyzeLimiter, urlValidator, analyze);
  router.get('/:platform/:videoId', validateVideoParams, getVideo);
  return router;
}
