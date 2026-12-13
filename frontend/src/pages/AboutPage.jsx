import PageShell from '../components/layout/PageShell.jsx';

export default function AboutPage() {
  return (
    <PageShell title="About VideoFetch">
      <p>
        VideoFetch helps you understand a video link at a glance: which platform it belongs to, who made it, how long
        it is, and what it looks like.
      </p>
      <p>
        We only use official platform APIs and embeds. VideoFetch never bypasses DRM, paywalls, private-video
        restrictions or platform access controls. Downloads are offered only when the media source explicitly
        authorizes them.
      </p>
    </PageShell>
  );
}
