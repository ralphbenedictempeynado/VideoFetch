import { useEffect, useRef, useState } from 'react';
import { startDownload } from '../services/downloads.js';
import { toApiError } from '../services/api.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Alert from '../components/ui/Alert.jsx';
import UrlInput from '../components/video/UrlInput.jsx';
import VideoResult from '../components/video/VideoResult.jsx';
import HowItWorksSection from '../components/home/HowItWorksSection.jsx';
import { useAnalyze } from '../hooks/useAnalyze.js';

function ResultSkeleton() {
  return (
    <div aria-hidden="true" className="grid animate-pulse gap-6 rounded-2xl border border-slate-200 p-6 md:grid-cols-5 dark:border-slate-800">
      <div className="aspect-video rounded-xl bg-slate-200 md:col-span-3 dark:bg-slate-800" />
      <div className="space-y-3 md:col-span-2">
        <div className="h-5 w-20 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-6 w-full rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-6 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-20 rounded bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  );
}

export default function HomePage() {
  const { status, result, error, analyze } = useAnalyze();
  const resultRef = useRef(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  async function onDownload() {
    setDownloading(true);
    setDownloadError('');
    try {
      await startDownload({ downloadId: result.downloadId });
    } catch (err) {
      setDownloadError(toApiError(err).message);
    } finally {
      setDownloading(false);
    }
  }

  useEffect(() => {
    if (status === 'success' || status === 'error') {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [status]);

  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-80 max-w-3xl rounded-full bg-indigo-500/20 blur-3xl dark:bg-indigo-500/10" />
        <div className="relative mx-auto flex max-w-3xl flex-col items-center px-4 pt-20 pb-12 text-center sm:px-6 sm:pt-24">
          <StatusBadge />
          <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-6xl">Your Video, Simplified.</h1>
          <p className="mt-6 max-w-xl text-lg text-slate-600 dark:text-slate-300">
            Paste a YouTube or TikTok link to see the video&apos;s details, preview it, and download media when the source authorizes it.
          </p>
          <div className="mt-10 w-full">
            <UrlInput onSubmit={analyze} loading={status === 'loading'} />
          </div>
        </div>
      </section>

      <section ref={resultRef} aria-live="polite" className="mx-auto max-w-5xl scroll-mt-24 px-4 sm:px-6">
        {status === 'loading' && <ResultSkeleton />}
        {status === 'success' && (
          <VideoResult result={result} notice={downloadError || undefined} downloadProps={{ onDownload, downloading }} />
        )}
        {status === 'error' && error.details && (
          <VideoResult details={error.details} notice={error.message} />
        )}
        {status === 'error' && !error.details && (
          <Alert tone="error" title="We couldn't analyze that link">{error.message}</Alert>
        )}
      </section>

      <HowItWorksSection />
    </>
  );
}
