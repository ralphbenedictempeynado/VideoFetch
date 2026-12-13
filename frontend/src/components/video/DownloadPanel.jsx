import { Download, ExternalLink, ShieldCheck, ShieldAlert } from 'lucide-react';
import { PLATFORM_META } from '../../utils/platform.js';

const OFFICIAL_OPTIONS = {
  youtube:
    'YouTube does not provide a public download API. You can watch it on YouTube, or save it for offline viewing in the YouTube app where your account and region allow it.',
  tiktok:
    'TikTok only allows downloads that the creator has enabled, through the TikTok app’s own Save video option.',
};

/**
 * Shows download availability. `downloadAvailable` comes from the backend and is true only when an
 * authorized media source exists. `onDownload` is supplied by the authorized download module (Phase 5).
 */
export default function DownloadPanel({ platform, watchUrl, downloadAvailable, onDownload, downloading }) {
  const name = PLATFORM_META[platform]?.name ?? 'the platform';

  if (downloadAvailable && onDownload) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <div className="flex-1">
            <p className="font-semibold text-emerald-900 dark:text-emerald-100">Authorized download available</p>
            <p className="mt-1 text-sm text-emerald-800/80 dark:text-emerald-200/80">The media source permits downloading this file.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDownload}
          disabled={downloading}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
        >
          <Download className="h-4 w-4" /> {downloading ? 'Preparing...' : 'Download'}
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 text-slate-500" aria-hidden="true" />
        <div className="flex-1 text-sm">
          <p className="font-semibold text-slate-900 dark:text-slate-100">Download unavailable</p>
          <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-400">
            No authorized download source is available for this video. {OFFICIAL_OPTIONS[platform]}
          </p>
        </div>
      </div>
      {watchUrl && (
        <a
          href={watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          Open on {name} <ExternalLink className="h-4 w-4" />
        </a>
      )}
    </div>
  );
}
