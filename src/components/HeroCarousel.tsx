import { Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MediaItem } from '../types/media';
import { PWAInstallButton } from './PWAInstallButton';

interface HeroCarouselProps {
  items: MediaItem[];
  onSelectMedia: (item: MediaItem) => void;
}

const HERO_BACKDROP = '/src/assets/images/cineglass_hero_backdrop_1796438085924.jpg';

function typeLabel(type: MediaItem['media_type']) {
  if (type === 'anime') return 'أنمي';
  if (type === 'movie') return 'فيلم';
  return 'مسلسل';
}

export function HeroCarousel({ items, onSelectMedia }: HeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const slides = items.length > 0 ? items : [];

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 3000);

    return () => window.clearInterval(timer);
  }, [slides.length, paused]);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  const current = slides[activeIndex] ?? null;
  const backdropUrl = current?.banner || current?.poster || HERO_BACKDROP;

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="mx-auto w-full max-w-[1360px] px-3 sm:px-6 pt-3 sm:pt-4"
    >
      <div className="relative min-h-[280px] sm:min-h-[360px] lg:min-h-[400px] w-full overflow-hidden rounded-3xl border border-white/[0.08] bg-zinc-950">
        {/* Background Slides */}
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
                idx === activeIndex ? 'opacity-60' : 'opacity-0 pointer-events-none'
              }`}
            />
          ))
        ) : (
          <img
            src={backdropUrl}
            alt="CineGlass"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/20"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-l from-black/90 via-black/45 to-transparent"
        />

        <div className="relative z-10 flex h-full min-h-[280px] sm:min-h-[360px] lg:min-h-[400px] flex-col justify-end p-5 sm:p-9 max-w-2xl">
          <div className="text-[11px] sm:text-xs font-medium tracking-wide text-amber-300">
            {current ? `${typeLabel(current.media_type)} · مختارات اليوم` : 'اختيارات CineGlass'}
          </div>

          <h1 className="mt-1.5 font-display text-2xl sm:text-4xl font-semibold tracking-tight text-white [text-wrap:balance]">
            {current ? current.title : 'CineGlass Cinema'}
          </h1>

          {current && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-300 tabular-nums">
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
                  <span className="text-amber-300">{current.rating.toFixed(1)} ★</span>
                </>
              )}
              {current.genres.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-zinc-400">{current.genres.slice(0, 3).join(' / ')}</span>
                </>
              )}
            </div>
          )}

          <p className="mt-2.5 line-clamp-2 text-xs sm:text-sm leading-relaxed text-zinc-200 max-w-xl">
            {current?.summary ||
              'منصة مشاهدة حديثة بواجهة Apple TV الزجاجية للمسلسلات والأنمي والأفلام.'}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => current && onSelectMedia(current)}
                disabled={!current}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white px-5 py-2 text-xs sm:text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>مشاهدة الآن</span>
              </button>

              <div className="hidden md:block">
                <PWAInstallButton variant="hero" />
              </div>
            </div>

            {/* Slide Switcher Indicators */}
            {slides.length > 1 && (
              <div className="flex items-center gap-1.5" role="tablist" aria-label="شرائح العرض الرئيسي">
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
                        isCurrent ? 'w-6 bg-white' : 'w-2 bg-white/30 hover:bg-white/60'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
