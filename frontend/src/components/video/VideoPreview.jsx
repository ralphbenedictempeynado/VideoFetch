import { useState } from 'react';
import { CirclePlay, ImageOff } from 'lucide-react';
import { PLATFORM_META } from '../../utils/platform.js';

/**
 * Thumbnail with a click-to-load official embed. The iframe is only created after the user asks
 * for it, so no third-party player loads (or tracks) until then.
 */
export default function VideoPreview({ platform, title, thumbnailUrl, embedUrl, embeddable }) {
  const [playing, setPlaying] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const canEmbed = Boolean(embedUrl) && embeddable !== false;
  const isTikTok = platform === 'tiktok';
  const aspect = isTikTok ? 'aspect-[9/16] max-h-[560px] mx-auto' : 'aspect-video';

  if (playing && canEmbed) {
    return (
      <div className={`overflow-hidden rounded-xl bg-black ${aspect}`}>
        <iframe
          src={`${embedUrl}${embedUrl.includes('?') ? '&' : '?'}autoplay=1`}
          title={title || 'Video preview'}
          className="h-full w-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        />
      </div>
    );
  }

  const showImage = thumbnailUrl && !imgFailed;
  return (
    <div className={`group relative overflow-hidden rounded-xl bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900 ${aspect}`}>
      {showImage ? (
        <img
          src={thumbnailUrl}
          alt={title ? `Thumbnail for ${title}` : 'Video thumbnail'}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
        />
      ) : (
        canEmbed ? (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-md bg-black/40 px-2 py-1 text-xs font-medium text-white">
            <ImageOff className="h-3.5 w-3.5" aria-hidden="true" /> Thumbnail unavailable
          </span>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
            <ImageOff className="h-8 w-8" aria-hidden="true" />
            <span className="text-xs font-medium">{PLATFORM_META[platform]?.name ?? 'Video'} thumbnail unavailable</span>
          </div>
        )
      )}
      {canEmbed && (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="absolute inset-0 flex items-center justify-center bg-black/0 transition hover:bg-black/25 focus-visible:bg-black/25"
          aria-label="Play official embedded preview"
        >
          <CirclePlay className="h-16 w-16 text-white drop-shadow-lg transition group-hover:scale-110" strokeWidth={1.5} />
        </button>
      )}
    </div>
  );
}
