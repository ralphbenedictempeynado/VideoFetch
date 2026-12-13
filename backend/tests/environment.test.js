import { describe, expect, it } from 'vitest';
import { env, validateEnvironment } from '../src/config/environment.js';

describe('environment configuration', () => {
  it('loads required values from .env', () => {
    expect(env.databaseUrl).toMatch(/^postgres(ql)?:\/\//);
    expect(() => validateEnvironment()).not.toThrow();
  });

  it('never exposes secrets as mutable config', () => {
    expect(Object.isFrozen(env)).toBe(true);
    expect(Object.isFrozen(env.storage)).toBe(true);
  });
});
