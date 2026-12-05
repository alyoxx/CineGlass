import { useEffect, useState } from 'react';
import type { MediaItem } from '../types/media';
import { getLatestSeriesProgress, getPlaybackProgress } from '../utils/playbackProgress';

interface MediaCardProps {
  item: MediaItem;
  onSelect: (item: MediaItem) => void;
  progressOverride?: { percent: number; label?: string } | null;
}

const POSTER_FALLBACK = '/src/assets/images/cineglass_poster_fallback_1796438086924.jpg';

export function MediaCard({ item, onSelect, progressOverride }: MediaCardProps) {
  const [imgSrc, setImgSrc] = useState(item.poster || item.poster_medium || POSTER_FALLBACK);
  const [savedPercent, setSavedPercent] = useState<number>(0);

  useEffect(() => {
    if (progressOverride) {
      setSavedPercent(progressOverride.percent);
      return;
    }
    const computeProgress = () => {
      const rec =
        item.media_type === 'series'
          ? getLatestSeriesProgress(item.id)
          : getPlaybackProgress(item.id);
      if (rec && rec.duration > 0) {
        setSavedPercent(Math.min(100, Math.max(4, Math.round((rec.time / rec.duration) * 100))));
      } else {
        setSavedPercent(0);
      }
    };
    computeProgress();
    window.addEventListener('cineglass:playback-updated', computeProgress);
    return () => window.removeEventListener('cineglass:playback-updated', computeProgress);
  }, [item.id, item.media_type, progressOverride]);

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="group text-right w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-2xl cursor-pointer"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl bg-zinc-900 border border-white/[0.08] transition-transform duration-200 ease-out group-hover:scale-[1.025] active:scale-[0.98]">
        <img
          src={imgSrc}
          alt={item.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgSrc(POSTER_FALLBACK)}
          className="h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        />

        {savedPercent > 0 && (
          <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 h-1 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-amber-400"
              style={{ width: `${savedPercent}%` }}
            />
          </div>
        )}
      </div>

      <div className="mt-2 px-0.5">
        <h3 className="truncate text-xs sm:text-sm font-medium text-zinc-100 group-hover:text-white transition-colors">
          {item.title}
        </h3>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] sm:text-xs text-zinc-400 tabular-nums truncate">
          <span>
            {progressOverride?.label
              ? progressOverride.label
              : item.media_type === 'movie'
                ? 'فيلم'
                : item.media_type === 'anime'
                  ? 'أنمي'
                  : 'مسلسل'}
          </span>
          {item.year && (
            <>
              <span aria-hidden="true">·</span>
              <span>{item.year}</span>
            </>
          )}
          {item.rating !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">{item.rating.toFixed(1)} ★</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
}
