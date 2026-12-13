import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { NODE_ENV: 'test' },
    include: ['tests/**/*.test.js'],
    // Integration tests share one database; run files sequentially.
    fileParallelism: false,
  },
});
