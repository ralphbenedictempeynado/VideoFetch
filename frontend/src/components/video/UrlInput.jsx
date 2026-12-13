import { useState } from 'react';
import { ArrowRight, ClipboardPaste, Link2, LoaderCircle, X } from 'lucide-react';
import { guessPlatform, PLATFORM_META } from '../../utils/platform.js';

const HINTS = {
  invalid: { text: 'This does not look like a valid URL', className: 'text-rose-600 dark:text-rose-400' },
  unsupported: { text: 'Only YouTube and TikTok links are supported', className: 'text-amber-600 dark:text-amber-400' },
};

export default function UrlInput({ onSubmit, loading }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const guess = guessPlatform(value);
  const canPaste = typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.readText);

  function handleSubmit(e) {
    e.preventDefault();
    const url = value.trim();
    if (!url) {
      setError('Please paste a YouTube or TikTok video URL.');
      return;
    }
    setError('');
    onSubmit(url);
  }

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setValue(text.trim());
        setError('');
      }
    } catch {
      setError('Clipboard access was blocked. Paste with Ctrl+V or Cmd+V instead.');
    }
  }

  const hint = PLATFORM_META[guess]
    ? { text: `${PLATFORM_META[guess].name} link detected`, className: 'text-emerald-600 dark:text-emerald-400' }
    : HINTS[guess];

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full">
      <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-900/5 transition focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-500/10 sm:flex-row dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/20">
        <div className="flex flex-1 items-center gap-2 px-2">
          <Link2 className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
          <label htmlFor="video-url" className="sr-only">Video URL</label>
          <input
            id="video-url"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck="false"
            placeholder="https://www.youtube.com/watch?v=..."
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError('');
            }}
            disabled={loading}
            aria-invalid={Boolean(error)}
            aria-describedby="url-hint"
            className="h-11 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-slate-400 disabled:opacity-60"
          />
          {value && !loading && (
            <button type="button" onClick={() => setValue('')} aria-label="Clear URL" className="rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
              <X className="h-4 w-4" />
            </button>
          )}
          {!value && canPaste && (
            <button type="button" onClick={handlePaste} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200">
              <ClipboardPaste className="h-3.5 w-3.5" /> Paste
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
          {loading ? 'Analyzing...' : 'Analyze'}
        </button>
      </div>
      <p id="url-hint" className={`mt-3 min-h-5 text-sm ${error ? 'text-rose-600 dark:text-rose-400' : hint?.className ?? 'text-slate-500'}`}>
        {error || hint?.text || 'Supports youtube.com, youtu.be, YouTube Shorts and tiktok.com video links.'}
      </p>
    </form>
  );
}
