import { Play, X } from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '../i18n/useLanguage';
import type { MediaItem } from '../types/media';
import {
  clearPlaybackProgress,
  formatPlaybackTime,
  type PlaybackRecord,
} from '../utils/playbackProgress';

interface ContinueWatchingCardProps {
  record: PlaybackRecord;
  onSelect: (item: MediaItem) => void;
}

const HERO_FALLBACK = '/src/assets/images/cineglass_hero_backdrop_1796438085924.jpg';

export function ContinueWatchingCard({ record, onSelect }: ContinueWatchingCardProps) {
  const { lang, t } = useLanguage();
  const initialImg =
    record.still || record.item?.banner || record.poster || record.item?.poster || HERO_FALLBACK;
  const [imgSrc, setImgSrc] = useState(initialImg);

  if (!record.item) return null;

  const percent =
    record.duration > 0
      ? Math.min(100, Math.max(5, Math.round((record.time / record.duration) * 100)))
      : 18;

  const subLabel =
    record.season && record.episode
      ? lang === 'ar'
        ? `م${record.season} · ح${record.episode} · ${formatPlaybackTime(record.time)}`
        : `S${record.season} · E${record.episode} · ${formatPlaybackTime(record.time)}`
      : `${t('resume')} · ${formatPlaybackTime(record.time)}`;

  return (
    <div className="snap-start shrink-0 w-[240px] sm:w-[290px] group relative">
      <div
        role="button"
        tabIndex={0}
        onClick={() => record.item && onSelect(record.item)}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && record.item) {
            e.preventDefault();
            onSelect(record.item);
          }
        }}
        className="w-full cursor-pointer text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-2xl"
      >
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-zinc-900 transition-transform duration-200 ease-out group-hover:scale-[1.02] active:scale-[0.98]">
          <img
            src={imgSrc}
            alt={record.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgSrc(HERO_FALLBACK)}
            className="h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent"
          />

          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-black shadow-xl">
              <Play strokeWidth={1.65} className="h-4 w-4 fill-current" />
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-3 bottom-2.5 h-1 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-amber-400"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        <div className="mt-2 px-0.5">
          <h3 className="truncate text-xs sm:text-sm font-medium text-zinc-100 group-hover:text-white transition-colors">
            {record.title}
          </h3>
          <p className="mt-0.5 truncate text-[11px] sm:text-xs text-zinc-400 tabular-nums">
            {subLabel}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          clearPlaybackProgress(record.key);
        }}
        aria-label={t('clear')}
        className="glass-elevated absolute top-2 end-2 z-10 flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 opacity-0 group-hover:opacity-100 hover:text-white transition-opacity cursor-pointer"
      >
        <X strokeWidth={1.65} className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
