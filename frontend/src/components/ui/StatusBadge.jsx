import { RefreshCw } from 'lucide-react';
import { useBackendStatus } from '../../hooks/useBackendStatus.js';

const STYLES = {
  checking: { dot: 'bg-slate-400 animate-pulse', label: 'Checking service' },
  online: { dot: 'bg-emerald-500', label: 'Service online' },
  degraded: { dot: 'bg-amber-500', label: 'Service degraded' },
  offline: { dot: 'bg-rose-500', label: 'Service offline' },
};

// Live indicator backed by GET /api/health.
export default function StatusBadge() {
  const { status, detail, recheck } = useBackendStatus();
  const style = STYLES[status];
  return (
    <button
      type="button"
      onClick={recheck}
      title={detail || style.label}
      className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/70 px-3 py-1 text-xs font-medium text-slate-600 backdrop-blur transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:bg-slate-900"
    >
      <span className={`h-2 w-2 rounded-full ${style.dot}`} />
      {style.label}
      <RefreshCw className={`h-3 w-3 ${status === 'checking' ? 'animate-spin' : ''}`} aria-hidden="true" />
    </button>
  );
}
