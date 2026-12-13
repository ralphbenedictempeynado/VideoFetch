import { useCallback, useEffect, useState } from 'react';
import { Download, FileVideo, LoaderCircle, Trash2, Upload } from 'lucide-react';
import Alert from '../ui/Alert.jsx';
import PlatformBadge from '../ui/PlatformBadge.jsx';
import { ALLOWED_UPLOAD_TYPES, deleteFile, listMyFiles, startDownload, uploadFile } from '../../services/downloads.js';
import { toApiError } from '../../services/api.js';

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}

export default function MyFiles({ tiktokLinked }) {
  const [files, setFiles] = useState(null);
  const [file, setFile] = useState(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      setFiles(await listMyFiles());
    } catch (err) {
      setError(toApiError(err).message);
      setFiles([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onUpload(e) {
    e.preventDefault();
    setError('');
    if (!file) return setError('Choose a video file to upload.');
    if (!ALLOWED_UPLOAD_TYPES.includes(file.type)) return setError('Only MP4, MOV and WebM files are allowed.');
    if (!confirmed) return setError('Please confirm that you own this video or are authorized to distribute it.');
    setProgress(0);
    try {
      await uploadFile(file, { videoUrl: videoUrl.trim() || undefined, onProgress: setProgress });
      setFile(null);
      setVideoUrl('');
      setConfirmed(false);
      e.target.reset();
      await load();
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setProgress(null);
    }
  }

  async function onDownload(id) {
    setBusyId(id);
    setError('');
    try {
      await startDownload({ downloadId: id });
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(id) {
    setBusyId(id);
    setError('');
    try {
      await deleteFile(id);
      await load();
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/60">
      <div>
        <h2 className="font-semibold">My files</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Upload videos you own to get private, expiring download links. Files are deleted automatically when they expire.
        </p>
      </div>

      <form onSubmit={onUpload} className="space-y-3">
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 p-4 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50">
          <FileVideo className="h-5 w-5 text-slate-400" aria-hidden="true" />
          <span className="truncate">{file ? `${file.name} (${formatBytes(file.size)})` : 'Choose an MP4, MOV or WebM file'}</span>
          <input type="file" accept={ALLOWED_UPLOAD_TYPES.join(',')} className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        {tiktokLinked && (
          <div className="space-y-1">
            <label htmlFor="link-url" className="text-xs font-medium text-slate-600 dark:text-slate-400">Optional: link to your TikTok video</label>
            <input id="link-url" type="url" placeholder="https://www.tiktok.com/@you/video/..." value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900" />
            <p className="text-xs text-slate-500">TikTok must confirm the video is yours. Then the download button appears when you analyze that link.</p>
          </div>
        )}
        <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1" />
          I own this video or am authorized to distribute it.
        </label>
        <button type="submit" disabled={progress !== null}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">
          {progress !== null ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {progress !== null ? `Uploading ${Math.round(progress * 100)}%` : 'Upload'}
        </button>
      </form>

      {error && <Alert tone="error">{error}</Alert>}

      {files === null ? (
        <LoaderCircle className="h-5 w-5 animate-spin text-slate-400" />
      ) : files.length === 0 ? (
        <p className="text-sm text-slate-500">No files yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.fileName}</p>
                <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  {formatBytes(f.fileSize)} · expires {new Date(f.expiresAt).toLocaleString()}
                  {f.video && <PlatformBadge platform={f.video.platform} />}
                </p>
              </div>
              <button type="button" onClick={() => onDownload(f.id)} disabled={busyId === f.id} aria-label={`Download ${f.fileName}`}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800">
                <Download className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => onDelete(f.id)} disabled={busyId === f.id} aria-label={`Delete ${f.fileName}`}
                className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:hover:bg-rose-950/40">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
