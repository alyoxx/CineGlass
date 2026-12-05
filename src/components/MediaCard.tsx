import { useState } from 'react';
import type { MediaItem } from '../types/media';

interface MediaCardProps {
  item: MediaItem;
  onSelect: (item: MediaItem) => void;
}

const POSTER_FALLBACK = '/src/assets/images/cineglass_poster_fallback_1796438086924.jpg';

export function MediaCard({ item, onSelect }: MediaCardProps) {
  const [imgSrc, setImgSrc] = useState(item.poster || item.poster_medium || POSTER_FALLBACK);

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="group text-right w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-2xl cursor-pointer"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl bg-zinc-900 border border-white/[0.08] transition-transform duration-200 ease-out group-hover:scale-[1.025]">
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
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        />
        <div className="pointer-events-none absolute inset-x-3 bottom-3 opacity-0 translate-y-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0">
          <span className="inline-block text-xs font-medium text-white/95">
            عرض التفاصيل
          </span>
        </div>
      </div>

      <div className="mt-2.5 px-0.5">
        <h3 className="truncate text-sm font-medium text-zinc-100 group-hover:text-white transition-colors">
          {item.title}
        </h3>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums truncate">
          <span>{item.media_type === 'movie' ? 'فيلم' : 'مسلسل'}</span>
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
