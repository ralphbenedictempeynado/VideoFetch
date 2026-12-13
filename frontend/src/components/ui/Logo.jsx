import { Play } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500 text-white shadow-sm">
        <Play className="h-4 w-4 fill-current" />
      </span>
      <span className="text-lg">VideoFetch</span>
    </Link>
  );
}
