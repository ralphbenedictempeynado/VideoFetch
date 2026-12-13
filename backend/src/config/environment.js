// Loads and validates environment variables once, at startup.
// Fails fast in production when required values are missing.
import 'dotenv/config';

function int(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`Environment variable ${name} must be a non-negative integer.`);
  }
  return n;
}

function list(name, fallback = []) {
  const raw = process.env[name];
  if (!raw) return fallback;
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

const nodeEnv = process.env.NODE_ENV || 'development';

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: int('PORT', 4000),
  corsOrigins: list('CORS_ORIGINS', ['http://localhost:5173']),
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  rateLimitWindowMs: int('RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000),
  rateLimitMax: int('RATE_LIMIT_MAX', 100),
  // Feature flags derived from configuration (no secrets exposed).
  youtubeApiKey: process.env.YOUTUBE_API_KEY || '',
  tiktok: Object.freeze({
    clientKey: process.env.TIKTOK_CLIENT_KEY || '',
    clientSecret: process.env.TIKTOK_CLIENT_SECRET || '',
    redirectUri: process.env.TIKTOK_REDIRECT_URI || '',
  }),
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY || '',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  metadataCacheHours: int('METADATA_CACHE_HOURS', 24),
  storageDir: process.env.STORAGE_DIR || './storage',
  storage: Object.freeze({
    driver: process.env.STORAGE_DRIVER === 's3' ? 's3' : 'local',
    s3: Object.freeze({
      bucket: process.env.S3_BUCKET || '',
      region: process.env.S3_REGION || '',
      endpoint: process.env.S3_ENDPOINT || '',
      accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      prefix: process.env.S3_PREFIX || 'uploads/',
    }),
  }),
  maxUploadBytes: int('MAX_UPLOAD_BYTES', 100 * 1024 * 1024),
  downloadLinkTtlSeconds: int('DOWNLOAD_LINK_TTL_SECONDS', 15 * 60),
  fileRetentionHours: int('FILE_RETENTION_HOURS', 24),
});

export function validateEnvironment() {
  const missing = [];
  if (!env.databaseUrl) missing.push('DATABASE_URL');
  if (!env.jwtSecret) missing.push('JWT_SECRET');
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
  if (env.tokenEncryptionKey && !/^[0-9a-f]{64}$/i.test(env.tokenEncryptionKey)) {
    throw new Error('TOKEN_ENCRYPTION_KEY must be 64 hex characters (32 bytes).');
  }
  if (env.storage.driver === 's3') {
    const s3 = env.storage.s3;
    const missingS3 = ['bucket', 'accessKeyId', 'secretAccessKey'].filter((k) => !s3[k]);
    if (missingS3.length) throw new Error(`STORAGE_DRIVER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.`);
  }
  if (env.isProduction && env.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production.');
  }
}

export function isTikTokOAuthConfigured() {
  return Boolean(env.tiktok.clientKey && env.tiktok.clientSecret && env.tiktok.redirectUri && env.tokenEncryptionKey);
}
