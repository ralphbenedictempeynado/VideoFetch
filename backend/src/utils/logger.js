// Minimal structured logger that never writes secrets.
import { env } from '../config/environment.js';

const SENSITIVE_PARAMS = ['token', 'code', 'state', 'key', 'access_token', 'refresh_token', 'password'];

/** Removes sensitive query parameter values from a URL path for logging. */
export function redactUrl(url) {
  const [path, query] = String(url).split('?');
  if (!query) return path;
  const params = new URLSearchParams(query);
  for (const name of [...params.keys()]) {
    if (SENSITIVE_PARAMS.includes(name.toLowerCase())) params.set(name, '[REDACTED]');
  }
  return `${path}?${params.toString().replace(/%5BREDACTED%5D/g, '[REDACTED]')}`;
}

function write(level, message, fields) {
  if (env.isTest) return;
  const line = { time: new Date().toISOString(), level, message, ...fields };
  (level === 'error' ? console.error : console.log)(env.isProduction ? JSON.stringify(line) : `[${level}] ${message} ${fields ? JSON.stringify(fields) : ''}`);
}

export const logger = {
  info: (m, f) => write('info', m, f),
  warn: (m, f) => write('warn', m, f),
  error: (m, f) => write('error', m, f),
};
