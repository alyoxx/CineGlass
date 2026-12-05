import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../i18n/useLanguage';

export function MobileInstallToast() {
  const { t, lang } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.sessionStorage.getItem('cineglass:pwa-toast-dismissed') === '1';
  });
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem('cineglass:pwa-toast-dismissed', '1');
    } catch {
      // Ignore storage error
    }
  };

  return (
    <>
      <div className="fixed bottom-20 inset-x-3 z-30 md:hidden">
        <div className="glass-elevated flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 shadow-2xl shadow-black/70">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{t('installBannerTitle')}</p>
            <p className="truncate text-[11px] text-zinc-400">{t('installBannerSub')}</p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isInstallable) {
                  void install();
                } else if (isIOS) {
                  setShowIOSGuide(true);
                }
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              <Download strokeWidth={1.65} className="h-3.5 w-3.5" />
              <span>{t('installApp')}</span>
            </button>

            <button
              type="button"
              onClick={handleDismiss}
              aria-label={t('close')}
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <X strokeWidth={1.65} className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install CineGlass on iOS"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-md p-4 md:hidden"
        >
          <div className="glass-elevated w-full max-w-sm rounded-3xl p-6">
            <h3 className="font-display text-lg font-semibold text-white">
              {t('installBannerTitle')}
            </h3>
            <p className="mt-3 text-sm text-zinc-300 leading-relaxed">
              {lang === 'ar' ? (
                <>
                  1. اضغط على زر <strong>المشاركة</strong>{' '}
                  <Share className="inline h-4 w-4 text-amber-300 mx-0.5" /> في شريط Safari.
                  <br />
                  2. مرر للأسفل واختر <strong>إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong>.
                </>
              ) : (
                <>
                  1. Tap the <strong>Share</strong> button{' '}
                  <Share className="inline h-4 w-4 text-amber-300 mx-0.5" /> in Safari.
                  <br />
                  2. Scroll down and select <strong>Add to Home Screen</strong>.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-white py-2.5 text-sm font-semibold text-black cursor-pointer"
            >
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
