import PageShell from '../components/layout/PageShell.jsx';

export default function HowItWorksPage() {
  return (
    <PageShell title="How It Works">
      <ol className="list-decimal space-y-2 pl-5">
        <li>Paste a YouTube or TikTok video URL.</li>
        <li>VideoFetch validates the link and detects the platform.</li>
        <li>Video information is retrieved from official platform APIs.</li>
        <li>Media can be downloaded only when an authorized source provides the file.</li>
      </ol>
    </PageShell>
  );
}
