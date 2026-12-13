import { ClipboardPaste, Download, Eye, ScanSearch } from 'lucide-react';

const STEPS = [
  { icon: ClipboardPaste, title: 'Paste a URL', text: 'Drop in a YouTube or TikTok video link. We check it against an exact list of official domains.' },
  { icon: ScanSearch, title: 'Analyze the video', text: 'VideoFetch detects the platform and asks the official API for the video’s public details.' },
  { icon: Eye, title: 'Preview the details', text: 'See the title, creator, duration and thumbnail, and play the official embedded preview.' },
  { icon: Download, title: 'Download authorized media', text: 'Download only when the source authorizes it, such as your own uploads. Otherwise we link to the official option.' },
];

export default function HowItWorksSection({ headingLevel = 'h2' }) {
  const Heading = headingLevel;
  return (
    <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <Heading className="text-3xl font-bold tracking-tight sm:text-4xl">How it works</Heading>
        <p className="mt-4 text-slate-600 dark:text-slate-400">Four steps, using official platform APIs only.</p>
      </div>
      <ol className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold text-slate-400">0{i + 1}</span>
            </div>
            <h3 className="mt-4 font-semibold">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
