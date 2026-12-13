// Authorized download management.
//
// A file is downloadable only when its permission is verifiable by VideoFetch:
//   * the signed-in user uploaded it and confirmed they hold the rights to it, and
//   * optionally linked it to a platform video that the platform itself confirms they own
//     (TikTok Display API). YouTube ownership cannot be verified with an API key, so YouTube
//     links are refused.
// Nothing here ever fetches media from YouTube or TikTok.
import { Transform } from 'node:stream';
import jwt from 'jsonwebtoken';
import { getPrisma } from '../config/database.js';
import { env } from '../config/environment.js';
import { ApiError } from '../utils/response.js';
import { ALLOWED_TYPES, sanitizeFileName, sniffVideoType } from '../utils/fileType.js';
import { detectPlatform } from '../utils/platformDetector.js';
import * as storage from './storage.service.js';
import { getAccessToken } from './tiktokAccount.service.js';
import { queryOwnVideo, fetchTikTokOEmbed } from './tiktok.service.js';
import { MetadataUnavailableError } from './errors.js';

const NO_SOURCE = 'No authorized download source is available.';
const SNIFF_BYTES = 64;

class ValidationStream extends Transform {
  constructor(declaredType, maxBytes) {
    super();
    this.declaredType = declaredType;
    this.maxBytes = maxBytes;
    this.total = 0;
    this.head = Buffer.alloc(0);
    this.checked = false;
  }

  _transform(chunk, enc, cb) {
    this.total += chunk.length;
    if (this.total > this.maxBytes) return cb(new ApiError(413, 'File is too large.'));
    if (!this.checked) {
      this.head = Buffer.concat([this.head, chunk]);
      if (this.head.length < SNIFF_BYTES) return cb();
      const err = this.verify();
      if (err) return cb(err);
      this.push(this.head);
      return cb();
    }
    return cb(null, chunk);
  }

  _flush(cb) {
    if (!this.checked) {
      const err = this.verify();
      if (err) return cb(err);
      this.push(this.head);
    }
    cb();
  }

  verify() {
    this.checked = true;
    const actual = sniffVideoType(this.head);
    if (!actual || actual !== this.declaredType) {
      return new ApiError(415, 'File content does not match an allowed video type (MP4, MOV, WebM).');
    }
    return null;
  }
}

/** Confirms the user owns the platform video. Returns the Video row id to link. */
async function verifyOwnership(user, videoUrl, deps = {}) {
  const detection = detectPlatform(videoUrl);
  if (!detection.ok || detection.needsResolution) {
    throw new ApiError(400, 'Provide the full video URL to link this upload.');
  }
  if (detection.platform !== 'tiktok') {
    throw new ApiError(422, 'Ownership of YouTube videos cannot be verified. Upload without linking instead.');
  }
  const token = await getAccessToken(user.id, deps);
  if (!token) throw new ApiError(403, 'Connect your TikTok account to link uploads to your TikTok videos.');
  const own = await queryOwnVideo(detection.videoId, token, deps);
  if (!own) throw new ApiError(403, 'TikTok did not confirm that this video belongs to your account.');

  let meta = { title: own.title, duration: own.duration, thumbnailUrl: own.thumbnailUrl };
  try {
    const pub = await fetchTikTokOEmbed(detection.videoId, null, deps);
    meta = { ...pub, ...Object.fromEntries(Object.entries(meta).filter(([, v]) => v != null)) };
  } catch {
    // oEmbed is optional here.
  }
  const prisma = getPrisma();
  const video = await prisma.video.upsert({
    where: { platform_videoId: { platform: 'tiktok', videoId: detection.videoId } },
    create: {
      platform: 'tiktok',
      videoId: detection.videoId,
      originalUrl: own.shareUrl || `https://www.tiktok.com/player/v1/${detection.videoId}`,
      title: meta.title ?? null,
      creator: meta.creator ?? null,
      thumbnailUrl: meta.thumbnailUrl ?? null,
      duration: meta.duration ?? null,
    },
    update: {},
  });
  return video.id;
}

/**
 * Stores an uploaded file streamed from `req`.
 * @param {object} p { user, req, declaredType, contentLength, fileName, rightsConfirmed, videoUrl }
 */
export async function storeUpload(p, deps = {}) {
  if (p.rightsConfirmed !== 'owner') {
    throw new ApiError(400, 'You must confirm that you own or are authorized to distribute this file.');
  }
  const type = ALLOWED_TYPES[p.declaredType];
  if (!type) throw new ApiError(415, 'Only MP4, MOV and WebM video files are allowed.');
  if (Number.isFinite(p.contentLength) && p.contentLength > env.maxUploadBytes) {
    throw new ApiError(413, 'File is too large.');
  }

  // Verify the platform link before accepting any bytes.
  let videoRowId = null;
  if (p.videoUrl) {
    try {
      videoRowId = await verifyOwnership(p.user, p.videoUrl, deps.tiktok);
    } catch (err) {
      if (err instanceof MetadataUnavailableError) {
        throw new ApiError(503, 'TikTok could not be reached to verify ownership. Please try again.');
      }
      throw err;
    }
  }

  const key = storage.newKey(type.extension);
  const size = await storage.save(key, [p.req, new ValidationStream(p.declaredType, env.maxUploadBytes)], {
    contentType: p.declaredType,
  });
  if (size === 0) {
    await storage.remove(key);
    throw new ApiError(400, 'The uploaded file is empty.');
  }

  try {
    return await getPrisma().download.create({
      data: {
        userId: p.user.id,
        videoId: videoRowId,
        filePath: key,
        fileName: sanitizeFileName(p.fileName, type.extension),
        fileSize: size,
        mimeType: p.declaredType,
        permissionStatus: 'granted',
        expiresAt: new Date(Date.now() + env.fileRetentionHours * 3600 * 1000),
      },
      include: { video: true },
    });
  } catch (err) {
    await storage.remove(key);
    throw err;
  }
}

function isActive(d) {
  return d && d.permissionStatus === 'granted' && d.expiresAt > new Date();
}

export function publicDownload(d) {
  return {
    id: d.id,
    fileName: d.fileName,
    fileSize: d.fileSize,
    mimeType: d.mimeType,
    permissionStatus: d.permissionStatus,
    expiresAt: d.expiresAt.toISOString(),
    createdAt: d.createdAt.toISOString(),
    video: d.video ? { platform: d.video.platform, videoId: d.video.videoId, title: d.video.title } : null,
  };
}

export async function listForUser(userId) {
  const rows = await getPrisma().download.findMany({
    where: { userId, permissionStatus: 'granted', expiresAt: { gt: new Date() } },
    include: { video: true },
    orderBy: { createdAt: 'desc' },
  });
  return rows;
}

/** Finds the user's authorized file for a platform video, or null. */
export async function findAuthorizedForVideo(userId, platform, videoId) {
  if (!userId) return null;
  return getPrisma().download.findFirst({
    where: {
      userId,
      permissionStatus: 'granted',
      expiresAt: { gt: new Date() },
      video: { platform, videoId },
    },
    orderBy: { createdAt: 'desc' },
  });
}

/** Creates a short-lived, signed download link for a file the user is authorized to download. */
export async function requestLink(user, { downloadId, platform, videoId }) {
  let row = null;
  if (typeof downloadId === 'string') {
    row = await getPrisma().download.findUnique({ where: { id: downloadId } }).catch(() => null);
  } else if (typeof platform === 'string' && typeof videoId === 'string') {
    row = await findAuthorizedForVideo(user.id, platform, videoId);
  } else {
    throw new ApiError(400, 'Provide a downloadId, or a platform and videoId.');
  }
  // Same response whether the file does not exist or belongs to someone else.
  if (!row || row.userId !== user.id || !isActive(row)) throw new ApiError(404, NO_SOURCE);

  const ttl = env.downloadLinkTtlSeconds;
  const linkExpiresAt = new Date(Math.min(Date.now() + ttl * 1000, row.expiresAt.getTime()));
  const token = jwt.sign({ purpose: 'download', did: row.id, sub: user.id }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: Math.max(1, Math.floor((linkExpiresAt.getTime() - Date.now()) / 1000)),
  });
  return {
    downloadId: row.id,
    downloadUrl: `/api/download/${row.id}?token=${encodeURIComponent(token)}`,
    expiresAt: linkExpiresAt.toISOString(),
  };
}

/** Verifies a download link token and returns the row to stream. */
export async function authorizeRetrieval(downloadId, token) {
  if (typeof token !== 'string' || !token) throw new ApiError(401, 'A valid download link is required.');
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch (err) {
    if (err?.name === 'TokenExpiredError') throw new ApiError(410, 'This download link has expired.');
    throw new ApiError(401, 'A valid download link is required.');
  }
  if (payload.purpose !== 'download' || payload.did !== downloadId) {
    throw new ApiError(403, 'This download link is not valid for this file.');
  }
  const row = await getPrisma().download.findUnique({ where: { id: downloadId } });
  if (!row || row.userId !== payload.sub) throw new ApiError(404, NO_SOURCE);
  if (!isActive(row)) throw new ApiError(410, 'This download link has expired.');
  if (!(await storage.exists(row.filePath))) throw new ApiError(404, NO_SOURCE);
  return row;
}

export async function deleteForUser(userId, downloadId) {
  const prisma = getPrisma();
  const row = await prisma.download.findUnique({ where: { id: downloadId } }).catch(() => null);
  if (!row || row.userId !== userId) throw new ApiError(404, 'File not found.');
  await storage.remove(row.filePath);
  await prisma.download.delete({ where: { id: row.id } });
}

/** Marks expired files and deletes their bytes. Returns the number cleaned. */
export async function cleanupExpired() {
  const prisma = getPrisma();
  const expired = await prisma.download.findMany({
    where: { expiresAt: { lte: new Date() }, permissionStatus: { not: 'expired' } },
    select: { id: true, filePath: true },
  });
  for (const row of expired) {
    await storage.remove(row.filePath);
    await prisma.download.update({ where: { id: row.id }, data: { permissionStatus: 'expired' } });
  }
  // Platform metadata cache: delete rows not refreshed within 30 days (YouTube API policy).
  // Rows referenced by an active upload are kept.
  await prisma.video.deleteMany({
    where: {
      updatedAt: { lt: new Date(Date.now() - 30 * 24 * 3600 * 1000) },
      downloads: { none: { permissionStatus: 'granted' } },
    },
  });
  return expired.length;
}
