import { PLATFORM_META } from '../../utils/platform.js';

export default function PlatformBadge({ platform }) {
  const meta = PLATFORM_META[platform];
  if (!meta) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.name}
    </span>
  );
}
