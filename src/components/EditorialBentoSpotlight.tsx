import { Bookmark, Check, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n/useLanguage';
import type { MediaItem } from '../types/media';
import { isInWatchlist, toggleWatchlistItem } from '../utils/watchlist';

interface EditorialBentoSpotlightProps {
  title: string;
  items: MediaItem[];
  onSelect: (item: MediaItem) => void;
}

const HERO_FALLBACK = '/src/assets/images/cineglass_hero_backdrop_1796438085924.jpg';

export function EditorialBentoSpotlight({
  title,
  items,
  onSelect,
}: EditorialBentoSpotlightProps) {
  const { t } = useLanguage();
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  const showcase = items.slice(0, 4);
  const lead = showcase[0];
  const sideList = showcase.slice(1, 4);

  useEffect(() => {
    const sync = () => {
      const map: Record<string, boolean> = {};
      for (const entry of showcase) {
        map[entry.id] = isInWatchlist(entry.id);
      }
      setSavedIds(map);
    };
    sync();
    window.addEventListener('cineglass:watchlist-updated', sync);
    return () => window.removeEventListener('cineglass:watchlist-updated', sync);
  }, [items]);

  if (!lead) return null;

  const typeLabel = (type: MediaItem['media_type']) =>
    type === 'anime' ? t('animeLabel') : type === 'movie' ? t('movie') : t('seriesLabel');

  const leadSaved = Boolean(savedIds[lead.id]);

  return (
    <section className="mt-8 sm:mt-11">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-white">{title}</h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* Dominant 16:10 Widescreen Spotlight Card */}
        <div className="lg:col-span-7 relative group overflow-hidden rounded-3xl border border-white/[0.09] bg-zinc-950 min-h-[290px] sm:min-h-[360px]">
          <button
            type="button"
            onClick={() => onSelect(lead)}
            className="relative flex h-full w-full flex-col justify-end text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <img
              src={lead.banner || lead.poster || HERO_FALLBACK}
              alt={lead.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = HERO_FALLBACK;
              }}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#060608] via-[#060608]/55 to-transparent"
            />

            <div className="relative z-10 p-5 sm:p-7 max-w-xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300 tabular-nums">
                <span>{typeLabel(lead.media_type)}</span>
                {lead.year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{lead.year}</span>
                  </>
                )}
                {lead.rating !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{lead.rating.toFixed(1)} ★</span>
                  </>
                )}
              </div>

              <h3 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white [text-wrap:balance]">
                {lead.title}
              </h3>

              {lead.summary && (
                <p className="mt-2 line-clamp-2 text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  {lead.summary}
                </p>
              )}

              <div className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black group-hover:bg-zinc-200 transition-colors">
                <Play strokeWidth={1.65} className="h-3.5 w-3.5 fill-current" />
                <span>{t('watchNow')}</span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleWatchlistItem(lead);
            }}
            aria-label={leadSaved ? t('inWatchlist') : t('addToWatchlist')}
            className={`glass-elevated absolute top-4 end-4 z-20 flex h-10 w-10 items-center justify-center rounded-full transition-colors cursor-pointer ${
              leadSaved ? 'text-amber-300 border-amber-400/50' : 'text-zinc-200 hover:text-white'
            }`}
          >
            {leadSaved ? (
              <Check strokeWidth={1.75} className="h-4 w-4" />
            ) : (
              <Bookmark strokeWidth={1.65} className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Curated 3-Item Vertical Stack */}
        {sideList.length > 0 && (
          <div className="lg:col-span-5 flex flex-col justify-between gap-3.5">
            {sideList.map((entry) => {
              const saved = Boolean(savedIds[entry.id]);
              return (
                <div
                  key={`bento-${entry.id}`}
                  className="group relative flex flex-1 items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] transition-colors p-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onSelect(entry)}
                    className="flex flex-1 min-w-0 items-center gap-3.5 text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-xl"
                  >
                    <div className="relative w-28 sm:w-32 aspect-video shrink-0 overflow-hidden rounded-xl bg-zinc-900">
                      <img
                        src={entry.banner || entry.poster_medium || entry.poster || HERO_FALLBACK}
                        alt={entry.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = HERO_FALLBACK;
                        }}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>

                    <div className="min-w-0 flex-1 pe-8">
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 tabular-nums">
                        <span>{typeLabel(entry.media_type)}</span>
                        {entry.year && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{entry.year}</span>
                          </>
                        )}
                        {entry.rating !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-300">{entry.rating.toFixed(1)} ★</span>
                          </>
                        )}
                      </div>

                      <h3 className="mt-1 truncate text-sm font-medium text-white group-hover:text-amber-100 transition-colors">
                        {entry.title}
                      </h3>

                      {entry.genres.length > 0 && (
                        <p className="mt-0.5 truncate text-xs text-zinc-500">
                          {entry.genres.slice(0, 2).join(' · ')}
                        </p>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleWatchlistItem(entry)}
                    aria-label={saved ? t('inWatchlist') : t('addToWatchlist')}
                    className={`absolute top-1/2 -translate-y-1/2 end-2.5 flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                      saved
                        ? 'bg-amber-400/15 text-amber-300'
                        : 'bg-white/[0.05] text-zinc-400 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    {saved ? (
                      <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
                    ) : (
                      <Bookmark strokeWidth={1.65} className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
