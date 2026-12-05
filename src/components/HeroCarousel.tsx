import { Bookmark, Check, Globe, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n/useLanguage';
import type { MediaItem } from '../types/media';
import { isInWatchlist, toggleWatchlistItem } from '../utils/watchlist';
import { PWAInstallButton } from './PWAInstallButton';

interface HeroCarouselProps {
  items: MediaItem[];
  onSelectMedia: (item: MediaItem) => void;
  onOpenTunnel?: () => void;
  tunnelActive?: boolean;
}

const HERO_BACKDROP = '/src/assets/images/cineglass_hero_backdrop_1796438085924.jpg';

export function HeroCarousel({
  items,
  onSelectMedia,
  onOpenTunnel,
  tunnelActive = false,
}: HeroCarouselProps) {
  const { lang, t } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  const slides = items.slice(0, 5);

  useEffect(() => {
    const syncWatchlist = () => {
      const next: Record<string, boolean> = {};
      for (const s of slides) {
        next[s.id] = isInWatchlist(s.id);
      }
      setSavedIds(next);
    };
    syncWatchlist();
    window.addEventListener('cineglass:watchlist-updated', syncWatchlist);
    return () => window.removeEventListener('cineglass:watchlist-updated', syncWatchlist);
  }, [slides]);

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 5000);

    return () => window.clearInterval(timer);
  }, [slides.length, paused]);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  const current = slides[activeIndex] ?? null;
  const backdropUrl = current?.banner || current?.poster || HERO_BACKDROP;
  const currentSaved = current ? Boolean(savedIds[current.id]) : false;

  const typeLabel = (type: MediaItem['media_type']) =>
    type === 'anime' ? t('animeLabel') : type === 'movie' ? t('movie') : t('seriesLabel');

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative w-full min-h-[490px] sm:min-h-[560px] lg:min-h-[630px] flex items-end overflow-hidden bg-[#060608]"
    >
      {/* Full-Bleed Cinema Backdrop Layers */}
      {slides.length > 0 ? (
        slides.map((slide, idx) => (
          <img
            key={slide.id}
            src={slide.banner || slide.poster || HERO_BACKDROP}
            alt={slide.title}
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = HERO_BACKDROP;
            }}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
              idx === activeIndex ? 'opacity-70 scale-100' : 'opacity-0 scale-[1.02] pointer-events-none'
            }`}
          />
        ))
      ) : (
        <img
          src={backdropUrl}
          alt="CineGlass"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-60"
        />
      )}

      {/* Multi-Directional Cinema Scrims fading seamlessly into #060608 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060608] via-[#060608]/60 to-black/35"
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          lang === 'ar'
            ? 'bg-gradient-to-l from-[#060608]/95 via-[#060608]/45 to-transparent'
            : 'bg-gradient-to-r from-[#060608]/95 via-[#060608]/45 to-transparent'
        }`}
      />

      {/* Foreground Content Container */}
      <div className="relative z-10 mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-24 pb-8 sm:pb-12">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          {/* Dominant Typographic Spotlight Anchor */}
          <div className="max-w-2xl">
            <div className="text-xs sm:text-[13px] font-medium tracking-wide text-amber-300">
              {current ? `${typeLabel(current.media_type)} · ${t('featuredToday')}` : 'CineGlass'}
            </div>

            <h1 className="mt-2 font-display text-3xl sm:text-5xl lg:text-[3.35rem] font-semibold tracking-tight leading-[1.08] text-white [text-wrap:balance]">
              {current ? current.title : 'CineGlass Cinema'}
            </h1>

            {current && (
              <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-zinc-300 tabular-nums">
                <span>{typeLabel(current.media_type)}</span>
                {current.year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{current.year}</span>
                  </>
                )}
                {current.rating !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300 font-medium">
                      {current.rating.toFixed(1)} ★
                    </span>
                  </>
                )}
                {current.episodes_count ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {current.episodes_count} {t('episodesCountLabel')}
                    </span>
                  </>
                ) : null}
                {current.genres.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-zinc-400">{current.genres.slice(0, 3).join(' / ')}</span>
                  </>
                )}
              </div>
            )}

            <p className="mt-3.5 line-clamp-2 sm:line-clamp-3 text-xs sm:text-[15px] leading-relaxed text-zinc-200/90 max-w-xl">
              {current?.summary ||
                (lang === 'ar'
                  ? 'سينما منزلية متكاملة للمسلسلات والأنمي والأفلام بتصميم داكن سلس وتجربة بث فورية.'
                  : 'Curated cinema hub for series, anime, and films with seamless adaptive streaming.')}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => current && onSelectMedia(current)}
                disabled={!current}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-white px-6 py-2.5 text-xs sm:text-sm font-semibold text-black hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 shadow-xl shadow-black/40"
              >
                <Play strokeWidth={1.65} className="h-4 w-4 fill-current shrink-0" />
                <span>{t('watchNow')}</span>
              </button>

              {current && (
                <button
                  type="button"
                  onClick={() => toggleWatchlistItem(current)}
                  aria-label={currentSaved ? t('inWatchlist') : t('addToWatchlist')}
                  className={`glass-surface inline-flex min-h-[46px] items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    currentSaved
                      ? 'text-amber-300 border-amber-400/40'
                      : 'text-zinc-100 hover:bg-white/12'
                  }`}
                >
                  {currentSaved ? (
                    <Check strokeWidth={1.75} className="h-4 w-4 shrink-0" />
                  ) : (
                    <Bookmark strokeWidth={1.65} className="h-4 w-4 shrink-0" />
                  )}
                  <span>{currentSaved ? t('inWatchlist') : t('addToWatchlist')}</span>
                </button>
              )}

              {onOpenTunnel && (
                <button
                  type="button"
                  onClick={onOpenTunnel}
                  className={`glass-surface inline-flex min-h-[46px] items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tunnelActive
                      ? 'border-amber-400/45 text-amber-200 bg-amber-400/10'
                      : 'text-zinc-100 hover:bg-white/12'
                  }`}
                >
                  <Globe strokeWidth={1.65} className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>{t('publicAccess')}</span>
                </button>
              )}

              <div className="hidden md:block">
                <PWAInstallButton variant="hero" />
              </div>
            </div>
          </div>

          {/* Storyboard Preview Selector (Desktop) + Compact Dots (Mobile/Tablet) */}
          {slides.length > 1 && (
            <div className="shrink-0">
              <div
                className="hidden lg:flex items-center gap-2.5"
                role="tablist"
                aria-label="Hero showcase"
              >
                {slides.map((slide, idx) => {
                  const isCurrent = idx === activeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={slide.title}
                      onClick={() => setActiveIndex(idx)}
                      className={`group relative w-28 aspect-video overflow-hidden rounded-xl border transition-all duration-200 cursor-pointer ${
                        isCurrent
                          ? 'border-white/70 scale-105 shadow-xl shadow-black/70'
                          : 'border-white/15 opacity-60 hover:opacity-95'
                      }`}
                    >
                      <img
                        src={slide.banner || slide.poster || HERO_BACKDROP}
                        alt={slide.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = HERO_BACKDROP;
                        }}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      <span className="absolute inset-x-1.5 bottom-2 truncate text-[10px] font-medium text-white text-start">
                        {slide.title}
                      </span>
                      {isCurrent && (
                        <span
                          key={`${slide.id}-${activeIndex}`}
                          style={{ animationPlayState: paused ? 'paused' : 'running' }}
                          className="animate-hero-progress absolute inset-x-0 bottom-0 h-[2.5px] bg-amber-400"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div
                className="flex lg:hidden items-center gap-1.5"
                role="tablist"
                aria-label="Hero slides"
              >
                {slides.map((slide, idx) => {
                  const isCurrent = idx === activeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={slide.title}
                      onClick={() => setActiveIndex(idx)}
                      className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                        isCurrent ? 'w-7 bg-white' : 'w-2 bg-white/30 hover:bg-white/60'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
