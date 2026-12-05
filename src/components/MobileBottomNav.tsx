import { Clapperboard, Compass, Download, Tv } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { NavSection } from './TopGlassBar';

interface MobileBottomNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
}

export function MobileBottomNav({ activeSection, onSelectSection }: MobileBottomNavProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const showInstallTab = !isInstalled && (isInstallable || isIOS);

  const tabs: Array<{ id: NavSection; label: string; icon: typeof Compass }> = [
    { id: 'discover', label: 'استكشاف', icon: Compass },
    { id: 'series', label: 'المسلسلات', icon: Tv },
    { id: 'movies', label: 'الأفلام', icon: Clapperboard },
  ];

  return (
    <>
      <nav
        aria-label="التنقل السريع للجوال"
        className="glass-elevated fixed bottom-0 inset-x-0 z-30 md:hidden border-t border-white/[0.09] pb-[env(safe-area-inset-bottom)]"
      >
        <div
          className={`grid h-14 items-center ${
            showInstallTab ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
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
                <Icon className="h-[19px] w-[19px]" />
                <span className="text-[11px] font-medium whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}

          {showInstallTab && (
            <button
              type="button"
              onClick={() => {
                if (isInstallable) {
                  void install();
                } else if (isIOS) {
                  setShowIOSGuide(true);
                }
              }}
              className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
            >
              <Download className="h-[19px] w-[19px]" />
              <span className="text-[11px] font-medium whitespace-nowrap">تثبيت</span>
            </button>
          )}
        </div>
      </nav>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md p-4 md:hidden"
        >
          <div className="glass-elevated w-full max-w-sm rounded-3xl p-6">
            <h3 className="font-display text-lg font-semibold text-white">
              إضافة CineGlass للشاشة الرئيسية
            </h3>
            <p className="mt-3 text-sm text-zinc-300 leading-relaxed">
              1. اضغط على زر <strong>المشاركة (Share)</strong> في شريط Safari بالأسفل.
              <br />
              2. اختر <strong>إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-white py-2.5 text-sm font-semibold text-black cursor-pointer"
            >
              حسناً
            </button>
          </div>
        </div>
      )}
    </>
  );
}
