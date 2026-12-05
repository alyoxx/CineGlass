import { Bookmark, Check, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n/useLanguage';
import type { MediaItem } from '../types/media';
import { getLatestSeriesProgress, getPlaybackProgress } from '../utils/playbackProgress';
import { isInWatchlist, toggleWatchlistItem } from '../utils/watchlist';

interface MediaCardProps {
  item: MediaItem;
  onSelect: (item: MediaItem) => void;
  variant?: 'poster' | 'landscape';
  progressOverride?: { percent: number; label?: string } | null;
}

const POSTER_FALLBACK = '/src/assets/images/cineglass_poster_fallback_1796438086924.jpg';
const HERO_FALLBACK = '/src/assets/images/cineglass_hero_backdrop_1796438085924.jpg';

export function MediaCard({
  item,
  onSelect,
  variant = 'poster',
  progressOverride,
}: MediaCardProps) {
  const { t } = useLanguage();
  const isLandscape = variant === 'landscape';
  const fallback = isLandscape ? HERO_FALLBACK : POSTER_FALLBACK;
  const preferredSrc = isLandscape
    ? item.banner || item.poster || item.poster_medium || fallback
    : item.poster || item.poster_medium || fallback;

  const [imgSrc, setImgSrc] = useState(preferredSrc);
  const [savedPercent, setSavedPercent] = useState<number>(0);
  const [bookmarked, setBookmarked] = useState<boolean>(() => isInWatchlist(item.id));

  useEffect(() => {
    setImgSrc(preferredSrc);
  }, [preferredSrc]);

  useEffect(() => {
    const syncWatchlist = () => setBookmarked(isInWatchlist(item.id));
    syncWatchlist();
    window.addEventListener('cineglass:watchlist-updated', syncWatchlist);
    return () => window.removeEventListener('cineglass:watchlist-updated', syncWatchlist);
  }, [item.id]);

  useEffect(() => {
    if (progressOverride) {
      setSavedPercent(progressOverride.percent);
      return;
    }
    const computeProgress = () => {
      const rec =
        item.media_type === 'series' || item.media_type === 'anime'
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

  const mediaTypeLabel =
    item.media_type === 'movie'
      ? t('movie')
      : item.media_type === 'anime'
        ? t('animeLabel')
        : t('seriesLabel');

  return (
    <div className="group relative w-full">
      <button
        type="button"
        onClick={() => onSelect(item)}
        className="w-full text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-2xl cursor-pointer"
      >
        <div
          className={`relative w-full overflow-hidden rounded-2xl bg-zinc-900 border border-white/[0.08] transition-transform duration-200 ease-out group-hover:scale-[1.025] active:scale-[0.98] ${
            isLandscape ? 'aspect-video' : 'aspect-[2/3]'
          }`}
        >
          <img
            src={imgSrc}
            alt={item.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgSrc(fallback)}
            className="h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent transition-opacity duration-200 ${
              isLandscape ? 'opacity-75 group-hover:opacity-95' : 'opacity-0 group-hover:opacity-100'
            }`}
          />

          <div className="pointer-events-none absolute inset-x-3 bottom-3.5 flex items-center gap-1.5 text-xs font-medium text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <Play strokeWidth={1.65} className="h-3.5 w-3.5 fill-current text-amber-300 shrink-0" />
            <span className="truncate">{t('watchNow')}</span>
          </div>

          {savedPercent > 0 && (
            <div className="pointer-events-none absolute inset-x-2.5 bottom-2 h-1 overflow-hidden rounded-full bg-white/20">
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
            <span>{progressOverride?.label ? progressOverride.label : mediaTypeLabel}</span>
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

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          toggleWatchlistItem(item);
        }}
        aria-label={bookmarked ? t('inWatchlist') : t('addToWatchlist')}
        className={`glass-elevated absolute top-2 end-2 z-10 flex h-8 w-8 items-center justify-center rounded-full transition-opacity cursor-pointer ${
          bookmarked
            ? 'opacity-100 text-amber-300 border-amber-400/50'
            : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-zinc-200 hover:text-white'
        }`}
      >
        {bookmarked ? (
          <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
        ) : (
          <Bookmark strokeWidth={1.65} className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}
