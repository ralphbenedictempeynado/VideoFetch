import { Link } from 'react-router-dom';

export default function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <img src="/icon.svg" alt="" width="32" height="32" className="h-8 w-8 rounded-lg shadow-sm" />
      <span className="text-lg">VideoFetch</span>
    </Link>
  );
}
