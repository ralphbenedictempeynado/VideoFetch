// Linking TikTok accounts via Login Kit, with encrypted token storage and refresh.
import { randomBytes } from 'node:crypto';
import { getPrisma } from '../config/database.js';
import { isTikTokOAuthConfigured } from '../config/environment.js';
import { decrypt, encrypt } from '../utils/crypto.js';
import { ApiError } from '../utils/response.js';
import * as tiktok from './tiktok.service.js';

const STATE_TTL_MS = 10 * 60 * 1000;
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

function ensureConfigured() {
  if (!isTikTokOAuthConfigured()) {
    throw new ApiError(503, 'TikTok account linking is not configured on this server.');
  }
}

export async function startLink(userId) {
  ensureConfigured();
  const state = randomBytes(32).toString('base64url');
  const prisma = getPrisma();
  await prisma.oAuthState.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await prisma.oAuthState.create({
    data: { id: state, userId, provider: 'tiktok', expiresAt: new Date(Date.now() + STATE_TTL_MS) },
  });
  return tiktok.buildAuthorizeUrl(state);
}

/** Consumes a one-time state and exchanges the code. Returns the linked userId. */
export async function completeLink({ state, code }, opts) {
  ensureConfigured();
  if (typeof state !== 'string' || typeof code !== 'string' || !state || !code) {
    throw new ApiError(400, 'Invalid TikTok authorization response.');
  }
  const prisma = getPrisma();
  // deleteMany makes the state single-use even under concurrent callbacks.
  const record = await prisma.oAuthState.findUnique({ where: { id: state } });
  const { count } = await prisma.oAuthState.deleteMany({ where: { id: state, provider: 'tiktok' } });
  if (!record || count !== 1 || record.expiresAt < new Date()) {
    throw new ApiError(400, 'TikTok authorization expired. Please try again.');
  }

  const t = await tiktok.exchangeCode(code, opts);
  const data = {
    openId: t.openId,
    scope: t.scope,
    accessTokenEnc: encrypt(t.accessToken),
    refreshTokenEnc: encrypt(t.refreshToken),
    accessTokenExpiresAt: new Date(Date.now() + t.expiresIn * 1000),
    refreshTokenExpiresAt: new Date(Date.now() + t.refreshExpiresIn * 1000),
  };
  // A TikTok account can be linked to only one VideoFetch user.
  await prisma.tikTokAccount.deleteMany({ where: { openId: t.openId, NOT: { userId: record.userId } } });
  await prisma.tikTokAccount.upsert({
    where: { userId: record.userId },
    create: { userId: record.userId, ...data },
    update: data,
  });
  return record.userId;
}

/** Returns a usable access token for the user, refreshing if needed, or null if not linked. */
export async function getAccessToken(userId, opts) {
  if (!isTikTokOAuthConfigured()) return null;
  const prisma = getPrisma();
  const account = await prisma.tikTokAccount.findUnique({ where: { userId } });
  if (!account) return null;

  if (account.accessTokenExpiresAt.getTime() - REFRESH_MARGIN_MS > Date.now()) {
    return decrypt(account.accessTokenEnc);
  }
  if (account.refreshTokenExpiresAt < new Date()) {
    await prisma.tikTokAccount.delete({ where: { userId } });
    return null;
  }
  const t = await tiktok.refreshAccessToken(decrypt(account.refreshTokenEnc), opts);
  await prisma.tikTokAccount.update({
    where: { userId },
    data: {
      scope: t.scope,
      accessTokenEnc: encrypt(t.accessToken),
      refreshTokenEnc: encrypt(t.refreshToken),
      accessTokenExpiresAt: new Date(Date.now() + t.expiresIn * 1000),
      refreshTokenExpiresAt: new Date(Date.now() + t.refreshExpiresIn * 1000),
    },
  });
  return t.accessToken;
}

export async function getLinkStatus(userId) {
  const account = await getPrisma().tikTokAccount.findUnique({ where: { userId } });
  return {
    configured: isTikTokOAuthConfigured(),
    linked: Boolean(account),
    scope: account?.scope ?? null,
  };
}

export async function unlink(userId, opts) {
  const prisma = getPrisma();
  const account = await prisma.tikTokAccount.findUnique({ where: { userId } });
  if (!account) return;
  try {
    await tiktok.revokeToken(decrypt(account.accessTokenEnc), opts);
  } finally {
    await prisma.tikTokAccount.delete({ where: { userId } });
  }
}
