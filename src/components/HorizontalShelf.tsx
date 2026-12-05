import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { useLanguage } from '../i18n/useLanguage';

interface HorizontalShelfProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  children: ReactNode;
}

export function HorizontalShelf({
  title,
  actionLabel,
  onAction,
  children,
}: HorizontalShelfProps) {
  const { lang } = useLanguage();
  const scrollerRef = useRef<HTMLDivElement>(null);

  const scrollByDirection = (direction: 'prev' | 'next') => {
    const el = scrollerRef.current;
    if (!el) return;
    const isRtl = document.documentElement.dir === 'rtl';
    const delta = Math.max(280, Math.round(el.clientWidth * 0.78));
    const sign = direction === 'next' ? (isRtl ? -1 : 1) : isRtl ? 1 : -1;
    el.scrollBy({ left: sign * delta, behavior: 'smooth' });
  };

  return (
    <section className="mt-8 sm:mt-10">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
          {title}
        </h2>

        <div className="flex items-center gap-2">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="min-h-[36px] px-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              {actionLabel}
            </button>
          )}
          <div className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollByDirection('prev')}
              aria-label={lang === 'ar' ? 'السابق' : 'Previous'}
              className="glass-surface flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
            >
              <ChevronRight strokeWidth={1.65} className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => scrollByDirection('next')}
              aria-label={lang === 'ar' ? 'التالي' : 'Next'}
              className="glass-surface flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
            >
              <ChevronLeft strokeWidth={1.65} className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="mt-3.5 flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
    </section>
  );
}
