// Storage for authorized media. Local filesystem driver; keys are server-generated UUIDs only.
// Swap this module for an S3-compatible driver in production (same interface).
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { env } from '../config/environment.js';

const KEY_PATTERN = /^[0-9a-f-]{36}\.(mp4|webm|mov)$/;

function root() {
  return path.resolve(env.storageDir);
}

/** Resolves a storage key to an absolute path, refusing anything outside the storage root. */
export function resolveKey(key) {
  if (typeof key !== 'string' || !KEY_PATTERN.test(key)) throw new Error('Invalid storage key.');
  const full = path.resolve(root(), key);
  if (path.dirname(full) !== root()) throw new Error('Invalid storage key.');
  return full;
}

export function newKey(extension) {
  return `${randomUUID()}.${extension}`;
}

/** Writes a readable stream to a new key. Caller handles validation transforms. */
export async function save(key, ...streams) {
  await mkdir(root(), { recursive: true });
  const full = resolveKey(key);
  try {
    await pipeline(...streams, createWriteStream(full, { flags: 'wx', mode: 0o600 }));
  } catch (err) {
    await rm(full, { force: true });
    throw err;
  }
  return (await stat(full)).size;
}

export function open(key) {
  return createReadStream(resolveKey(key));
}

export async function exists(key) {
  try {
    await stat(resolveKey(key));
    return true;
  } catch {
    return false;
  }
}

export async function remove(key) {
  try {
    await rm(resolveKey(key), { force: true });
  } catch {
    // Invalid keys are ignored.
  }
}
