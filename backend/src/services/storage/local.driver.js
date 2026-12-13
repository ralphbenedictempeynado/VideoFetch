// Local filesystem driver (development, single-instance deployments with a persistent disk).
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { assertKey } from './keys.js';

export function createLocalDriver({ dir }) {
  const root = path.resolve(dir);

  function resolveKey(key) {
    const full = path.resolve(root, assertKey(key));
    if (path.dirname(full) !== root) throw new Error('Invalid storage key.');
    return full;
  }

  return {
    name: 'local',
    resolveKey,
    async save(key, streams) {
      await mkdir(root, { recursive: true });
      const full = resolveKey(key);
      try {
        await pipeline(...streams, createWriteStream(full, { flags: 'wx', mode: 0o600 }));
      } catch (err) {
        await rm(full, { force: true });
        throw err;
      }
      return (await stat(full)).size;
    },
    async open(key) {
      return createReadStream(resolveKey(key));
    },
    async exists(key) {
      try {
        await stat(resolveKey(key));
        return true;
      } catch {
        return false;
      }
    },
    async remove(key) {
      try {
        await rm(resolveKey(key), { force: true });
      } catch {
        // Invalid keys are ignored.
      }
    },
  };
}
