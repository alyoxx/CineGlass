import { Clapperboard, Compass, Flame, Tv } from 'lucide-react';
import type { NavSection } from './TopGlassBar';

interface MobileBottomNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
}

export function MobileBottomNav({ activeSection, onSelectSection }: MobileBottomNavProps) {
  const tabs: Array<{ id: NavSection; label: string; icon: typeof Compass }> = [
    { id: 'discover', label: 'استكشاف', icon: Compass },
    { id: 'series', label: 'المسلسلات', icon: Tv },
    { id: 'anime', label: 'الأنمي', icon: Flame },
    { id: 'movies', label: 'الأفلام', icon: Clapperboard },
  ];

  return (
    <nav
      aria-label="التنقل السريع للجوال"
      className="glass-elevated fixed bottom-0 inset-x-0 z-30 md:hidden border-t border-white/[0.08] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid h-13 grid-cols-4 items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectSection(tab.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-amber-300' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              <span className="text-[11px] font-medium whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
