import PageShell from '../components/layout/PageShell.jsx';

const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL;

export default function ContactPage() {
  return (
    <PageShell title="Contact">
      {CONTACT_EMAIL ? (
        <p>
          Reach the VideoFetch team at{' '}
          <a className="font-medium text-indigo-600 hover:underline dark:text-indigo-400" href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      ) : (
        <p>A contact address has not been configured for this deployment yet.</p>
      )}
    </PageShell>
  );
}
