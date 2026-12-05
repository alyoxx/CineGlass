import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n/useLanguage';

export type NavSection = 'discover' | 'series' | 'anime' | 'movies' | 'hub' | 'watchlist';

interface TopGlassBarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenSearch: () => void;
}

export function TopGlassBar({
  activeSection,
  onSelectSection,
  onOpenSearch,
}: TopGlassBarProps) {
  const { t } = useLanguage();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems: Array<{ id: NavSection; label: string }> = [
    { id: 'discover', label: t('discover') },
    { id: 'series', label: t('series') },
    { id: 'anime', label: t('anime') },
    { id: 'movies', label: t('movies') },
    { id: 'hub', label: t('hub') },
    { id: 'watchlist', label: t('watchlist') },
  ];

  return (
    <header
      className={`fixed top-0 inset-x-0 z-30 pt-[env(safe-area-inset-top)] transition-colors duration-200 ${
        scrolled
          ? 'bg-[#060608]/85 backdrop-blur-2xl border-b border-white/[0.08] shadow-xl shadow-black/50'
          : 'bg-gradient-to-b from-black/80 via-black/40 to-transparent border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-12 sm:h-14 w-full max-w-[1360px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('discover')}
          className="font-display text-base sm:text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0 min-h-[40px] flex items-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md"
        >
          CineGlass
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-[13px] font-medium">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded ${
                  active ? 'text-white' : 'text-zinc-300/80 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-amber-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action (Spotlight Search trigger) */}
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label={t('searchPlaceholder')}
          className="flex items-center justify-between gap-2.5 rounded-xl bg-white/[0.08] border border-white/[0.1] px-3 py-1.5 min-h-[38px] min-w-[128px] sm:min-w-[200px] text-xs text-zinc-300 hover:bg-white/[0.14] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <span className="flex items-center gap-2 truncate">
            <Search strokeWidth={1.65} className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t('searchTrigger')}</span>
          </span>
          <kbd className="hidden sm:inline-block font-mono text-[10px] text-zinc-400 shrink-0">
            ⌘K
          </kbd>
        </button>
      </div>
    </header>
  );
}
