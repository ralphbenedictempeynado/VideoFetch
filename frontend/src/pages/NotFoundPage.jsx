import { Link } from 'react-router-dom';
import PageShell from '../components/layout/PageShell.jsx';

export default function NotFoundPage() {
  return (
    <PageShell title="Page not found">
      <p>The page you are looking for does not exist.</p>
      <Link to="/" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
        Back to home
      </Link>
    </PageShell>
  );
}
