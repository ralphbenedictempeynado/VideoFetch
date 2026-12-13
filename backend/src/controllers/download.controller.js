import * as downloads from '../services/download.service.js';
import * as storage from '../services/storage.service.js';
import { contentDisposition } from '../utils/fileType.js';
import { ApiError, sendSuccess } from '../utils/response.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createDownloadController(deps = {}) {
  // POST /api/download/upload  (raw body; Content-Type is the video MIME type)
  async function upload(req, res, next) {
    try {
      const declaredType = (req.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const row = await downloads.storeUpload(
        {
          user: req.user,
          req,
          declaredType,
          contentLength: req.get('content-length') ? Number(req.get('content-length')) : NaN,
          fileName: req.query.fileName,
          rightsConfirmed: req.get('x-rights-confirmation'),
          videoUrl: typeof req.query.videoUrl === 'string' && req.query.videoUrl ? req.query.videoUrl : null,
        },
        deps,
      );
      return sendSuccess(res, { file: downloads.publicDownload(row) }, 201);
    } catch (err) {
      // Stop reading a rejected upload so the client is not left streaming.
      if (!req.complete) res.set('Connection', 'close');
      return next(err);
    }
  }

  async function mine(req, res, next) {
    try {
      const rows = await downloads.listForUser(req.user.id);
      return sendSuccess(res, { files: rows.map(downloads.publicDownload) });
    } catch (err) {
      return next(err);
    }
  }

  // POST /api/download/request { downloadId } | { platform, videoId }
  async function request(req, res, next) {
    try {
      const link = await downloads.requestLink(req.user, req.body ?? {});
      return sendSuccess(res, link, 201);
    } catch (err) {
      return next(err);
    }
  }

  // GET /api/download/:downloadId?token=...
  async function retrieve(req, res, next) {
    try {
      const { downloadId } = req.params;
      if (!UUID.test(downloadId)) throw new ApiError(404, 'No authorized download source is available.');
      const row = await downloads.authorizeRetrieval(downloadId, req.query.token);
      res.set({
        'Content-Type': row.mimeType,
        'Content-Length': String(row.fileSize),
        'Content-Disposition': contentDisposition(row.fileName),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      const stream = await storage.open(row.filePath);
      stream.on('error', next);
      return stream.pipe(res);
    } catch (err) {
      return next(err);
    }
  }

  async function remove(req, res, next) {
    try {
      if (!UUID.test(req.params.downloadId)) throw new ApiError(404, 'File not found.');
      await downloads.deleteForUser(req.user.id, req.params.downloadId);
      return sendSuccess(res, { message: 'File deleted.' });
    } catch (err) {
      return next(err);
    }
  }

  return { upload, mine, request, retrieve, remove };
}
