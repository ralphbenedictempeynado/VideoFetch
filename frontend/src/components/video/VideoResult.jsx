import { Clock, User } from 'lucide-react';
import PlatformBadge from '../ui/PlatformBadge.jsx';
import Alert from '../ui/Alert.jsx';
import VideoPreview from './VideoPreview.jsx';
import DownloadPanel from './DownloadPanel.jsx';
import { formatDuration } from '../../utils/platform.js';

function Field({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <Icon className="h-4 w-4 text-slate-400" aria-hidden="true" />
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="ml-auto font-medium text-slate-800 dark:text-slate-200">{value ?? 'Not provided'}</span>
    </div>
  );
}

/**
 * Renders either a full result (metadata present) or a partial one (platform recognized, metadata
 * unavailable) built from `details`. Never fills in values the backend did not return.
 */
export default function VideoResult({ result, details, notice, downloadProps }) {
  const data = result ?? details;
  if (!data) return null;
  const metadata = result?.metadata ?? null;
  const title = metadata?.title;

  return (
    <article className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/5 sm:p-6 md:grid-cols-5 dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-black/20">
      <div className="md:col-span-3">
        <VideoPreview
          platform={data.platform}
          title={title}
          thumbnailUrl={metadata?.thumbnailUrl}
          embedUrl={data.embedUrl}
          embeddable={metadata?.embeddable}
        />
      </div>
      <div className="flex flex-col gap-4 md:col-span-2">
        <div className="flex flex-wrap items-center gap-2">
          <PlatformBadge platform={data.platform} />
          {result?.ownedByUser && (
            <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300">Your video</span>
          )}
          {result?.metadataStale && <span className="text-xs text-slate-500">Cached info</span>}
        </div>
        <h2 className="text-xl font-semibold leading-snug break-words">{title ?? 'Title unavailable'}</h2>
        {notice && <Alert tone="info">{notice}</Alert>}
        <div className="space-y-2.5 rounded-xl border border-slate-100 p-3 dark:border-slate-800">
          <Field icon={User} label="Creator" value={metadata?.creator} />
          <Field icon={Clock} label="Duration" value={formatDuration(metadata?.duration)} />
        </div>
        <a href={data.watchUrl} target="_blank" rel="noopener noreferrer" className="truncate text-xs text-slate-500 hover:text-indigo-600 hover:underline dark:hover:text-indigo-400" title={data.watchUrl}>
          {data.watchUrl}
        </a>
        <div className="mt-auto">
          <DownloadPanel platform={data.platform} watchUrl={data.watchUrl} downloadAvailable={Boolean(result?.downloadAvailable)} {...downloadProps} />
        </div>
      </div>
    </article>
  );
}
