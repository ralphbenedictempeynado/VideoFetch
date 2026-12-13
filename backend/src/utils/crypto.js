// AES-256-GCM encryption for secrets stored at rest (OAuth tokens).
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from '../config/environment.js';

function key() {
  if (!env.tokenEncryptionKey) throw new Error('TOKEN_ENCRYPTION_KEY is not configured.');
  return Buffer.from(env.tokenEncryptionKey, 'hex');
}

export function encrypt(plaintext) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, data].map((b) => b.toString('base64url')).join('.');
}

export function decrypt(payload) {
  const [iv, tag, data] = payload.split('.').map((p) => Buffer.from(p, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
