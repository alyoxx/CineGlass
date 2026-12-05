import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../i18n/useLanguage';

interface PWAInstallButtonProps {
  variant?: 'hero' | 'compact';
}

export function PWAInstallButton({ variant = 'hero' }: PWAInstallButtonProps) {
  const { lang, t } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'compact'
            ? 'inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl bg-amber-400/15 border border-amber-400/35 px-3.5 py-2 text-xs font-medium text-amber-200 hover:bg-amber-400/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'glass-surface inline-flex items-center justify-center gap-2 min-h-[42px] rounded-xl px-4 py-2 text-xs sm:text-sm font-medium text-zinc-100 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="h-4 w-4 text-amber-300 shrink-0" />
        <span>{t('installBannerTitle')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'compact'
              ? 'inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl bg-amber-400/15 border border-amber-400/35 px-3.5 py-2 text-xs font-medium text-amber-200 hover:bg-amber-400/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
              : 'glass-surface inline-flex items-center justify-center gap-2 min-h-[42px] rounded-xl px-4 py-2 text-xs sm:text-sm font-medium text-zinc-100 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
          }
        >
          <Download className="h-4 w-4 text-amber-300 shrink-0" />
          <span>{t('installApp')}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('installBannerTitle')}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md p-4"
          >
            <div className="glass-elevated w-full max-w-sm rounded-3xl p-6 shadow-2xl">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-lg font-semibold text-white">
                  {t('installBannerTitle')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t('close')}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-4 text-sm text-zinc-200 leading-relaxed">
                {lang === 'ar' ? (
                  <>
                    1. اضغط على أيقونة <strong>المشاركة</strong>{' '}
                    <Share className="inline h-4 w-4 text-amber-300 mx-0.5" /> في شريط Safari.
                    <br />
                    2. مرر للأسفل واختر <strong>إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong>.
                  </>
                ) : (
                  <>
                    1. Tap <strong>Share</strong>{' '}
                    <Share className="inline h-4 w-4 text-amber-300 mx-0.5" /> in Safari.
                    <br />
                    2. Choose <strong>Add to Home Screen</strong>.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[44px] rounded-xl bg-white py-2.5 text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                {t('close')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
