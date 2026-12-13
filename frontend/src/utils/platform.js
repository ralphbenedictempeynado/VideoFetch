// Client-side hint only, for instant UI feedback while typing.
// The backend performs the authoritative validation and detection.
const HOSTS = {
  youtube: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com'],
  tiktok: ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
};

export const PLATFORM_META = {
  youtube: { name: 'YouTube', dot: 'bg-red-500', badge: 'bg-red-500/10 text-red-600 dark:text-red-400' },
  tiktok: { name: 'TikTok', dot: 'bg-cyan-400', badge: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300' },
};

export function guessPlatform(input) {
  const value = input.trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'invalid';
    const host = url.hostname.replace(/\.$/, '');
    for (const [platform, hosts] of Object.entries(HOSTS)) {
      if (hosts.includes(host)) return platform;
    }
    return 'unsupported';
  } catch {
    return 'invalid';
  }
}

export function formatDuration(seconds) {
  if (!Number.isInteger(seconds) || seconds < 0) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}
