import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: {
      NODE_ENV: 'test',
      // Fake credentials so OAuth code paths are exercised; all HTTP calls are mocked in tests.
      YOUTUBE_API_KEY: 'test-youtube-key',
      TIKTOK_CLIENT_KEY: 'test-client-key',
      TIKTOK_CLIENT_SECRET: 'test-client-secret',
      TIKTOK_REDIRECT_URI: 'http://localhost:4000/api/auth/tiktok/callback',
      TOKEN_ENCRYPTION_KEY: '0'.repeat(64),
      FRONTEND_URL: 'http://localhost:5173',
      STORAGE_DIR: '/tmp/videofetch-test-storage',
      MAX_UPLOAD_BYTES: '4096',
    },
    include: ['tests/**/*.test.js'],
    // Integration tests share one database; run files sequentially.
    fileParallelism: false,
  },
});
