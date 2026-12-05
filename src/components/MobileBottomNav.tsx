import { Bookmark, Compass, Film, Server, Sparkles, Tv } from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage';
import type { NavSection } from './TopGlassBar';

interface MobileBottomNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
}

export function MobileBottomNav({ activeSection, onSelectSection }: MobileBottomNavProps) {
  const { t } = useLanguage();

  const tabs: Array<{ id: NavSection; label: string; icon: typeof Compass }> = [
    { id: 'discover', label: t('discover'), icon: Compass },
    { id: 'series', label: t('series'), icon: Tv },
    { id: 'anime', label: t('anime'), icon: Sparkles },
    { id: 'movies', label: t('movies'), icon: Film },
    { id: 'hub', label: t('hub'), icon: Server },
    { id: 'watchlist', label: t('watchlist'), icon: Bookmark },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="pointer-events-none fixed bottom-2.5 inset-x-3 z-30 md:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="pointer-events-auto mx-auto max-w-md rounded-[26px] bg-zinc-950/55 backdrop-blur-2xl border border-white/[0.12] shadow-[0_14px_38px_rgba(0,0,0,0.72)] p-1.5">
        <div className="grid grid-cols-6 items-center gap-0.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSection(tab.id)}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[20px] px-1 py-1 transition-all duration-200 cursor-pointer ${
                  active
                    ? 'bg-white/[0.13] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                    : 'text-zinc-400 hover:text-zinc-200 active:scale-95'
                }`}
              >
                <Icon
                  strokeWidth={active ? 1.9 : 1.55}
                  className={`h-[18px] w-[18px] transition-transform duration-200 ${
                    active ? 'text-amber-300 scale-105' : ''
                  }`}
                />
                <span className="text-[10px] font-medium whitespace-nowrap truncate max-w-[58px]">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
