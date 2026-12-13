// Storage keys are always server-generated: "<uuid>.<ext>". Anything else is refused.
import { randomUUID } from 'node:crypto';

const KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|webm|mov)$/;

export function assertKey(key) {
  if (typeof key !== 'string' || !KEY_PATTERN.test(key)) throw new Error('Invalid storage key.');
  return key;
}

export function newKey(extension) {
  return `${randomUUID()}.${extension}`;
}
