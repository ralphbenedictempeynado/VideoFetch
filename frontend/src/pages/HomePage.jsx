import StatusBadge from '../components/ui/StatusBadge.jsx';

// Phase 1 home: hero shell + live backend status. The URL analyzer is added in Phase 2/4.
export default function HomePage() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-80 max-w-3xl rounded-full bg-indigo-500/20 blur-3xl dark:bg-indigo-500/10"
      />
      <div className="relative mx-auto flex max-w-3xl flex-col items-center px-4 pt-24 pb-32 text-center sm:px-6">
        <StatusBadge />
        <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-6xl">Your Video, Simplified.</h1>
        <p className="mt-6 max-w-xl text-lg text-slate-600 dark:text-slate-300">
          Paste a YouTube or TikTok link to see the video&apos;s details, preview it, and download media when the
          source authorizes it.
        </p>
      </div>
    </section>
  );
}
