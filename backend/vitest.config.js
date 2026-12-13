import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: {
      NODE_ENV: 'test',
      // Fake key; all HTTP calls to YouTube are mocked in tests.
      YOUTUBE_API_KEY: 'test-youtube-key',
      STORAGE_DIR: '/tmp/videofetch-test-storage',
      MAX_UPLOAD_BYTES: '4096',
    },
    include: ['tests/**/*.test.js'],
    // Integration tests share one database; run files sequentially.
    fileParallelism: false,
  },
});
