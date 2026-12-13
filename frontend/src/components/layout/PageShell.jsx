// Consistent wrapper for simple content pages (About, Privacy, Terms, ...).
export default function PageShell({ title, children }) {
  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      <div className="mt-6 space-y-4 leading-relaxed text-slate-600 dark:text-slate-300">{children}</div>
    </section>
  );
}
