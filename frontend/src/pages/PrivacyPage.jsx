import PageShell from '../components/layout/PageShell.jsx';

export default function PrivacyPage() {
  return (
    <PageShell title="Privacy Policy">
      <p>
        When you analyze a link, VideoFetch sends the video ID to the relevant official platform API and may cache the
        public metadata it returns (title, creator, thumbnail, duration) to speed up repeat requests.
      </p>
      <p>
        If you create an account, we store your email address and a salted password hash. We never store passwords in
        plain text. Authorized media files are kept only temporarily and are removed when their download links expire.
      </p>
      <p>We do not sell personal data. Contact us to request deletion of your account data.</p>
    </PageShell>
  );
}
