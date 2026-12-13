// Express application factory. Kept separate from server.js so tests can import it.
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/environment.js';
import healthRoutes from './routes/health.routes.js';
import { createVideoRouter } from './routes/video.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createDownloadRouter } from './routes/download.routes.js';
import { createRateLimiter } from './middleware/rateLimit.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { requestLogger } from './middleware/requestLogger.middleware.js';

/**
 * @param {object} [options] test hooks: { videoRouter, authRouter, downloadRouter, globalLimiter }
 */
export function createApp(options = {}) {
  const app = express();

  app.disable('x-powered-by');
  // Render/Railway sit behind one proxy hop; needed for correct client IPs in rate limiting.
  if (env.isProduction) app.set('trust proxy', 1);

  app.use(requestLogger);
  // The API only serves JSON and file downloads, so the strictest CSP applies.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin / non-browser requests (no Origin header) and allowlisted origins.
        if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      // Auth uses Bearer tokens, not cookies, so credentialed CORS is unnecessary.
      credentials: false,
      methods: ['GET', 'POST', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Rights-Confirmation'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: '10kb' }));

  app.use('/api', options.globalLimiter ?? createRateLimiter());
  app.use('/api/health', healthRoutes);
  app.use('/api/video', options.videoRouter ?? createVideoRouter());
  app.use('/api/auth', options.authRouter ?? createAuthRouter());
  app.use('/api/download', options.downloadRouter ?? createDownloadRouter());

  app.use('/api', notFoundHandler);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
