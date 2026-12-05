import { Check, Copy, Terminal } from 'lucide-react';
import { useState } from 'react';

interface LocalSetupViewProps {
  bridgeConnected: boolean;
}

const INSTALL_CMD =
  'curl -sSL https://raw.githubusercontent.com/cineglass-app/CineGlass/main/install.sh | bash';

const RUN_CMD = 'cineglass';

export function LocalSetupView({ bridgeConnected }: LocalSetupViewProps) {
  const [copiedKey, setCopiedKey] = useState<'install' | 'run' | null>(null);

  const copyCommand = async (text: string, key: 'install' | 'run') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  return (
    <section className="mx-auto w-full max-w-[1120px] px-4 sm:px-6 py-10">
      <div className="glass-surface rounded-3xl p-6 sm:p-10">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white [text-wrap:balance]">
            التثبيت والتشغيل المحلي على جهازك
          </h1>
          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-zinc-300">
            تعمل منصة CineGlass محلياً عبر FastAPI على المنفذ 8000 وتقوم تلقائياً بإعداد وربط
            محرك البث walterwhite-69/Moviebox-API مع واجهة البيانات المفتوحة TVmaze API دون
            الحاجة إلى أي مفاتيح API.
          </p>
          <p className="mt-2 text-xs text-zinc-400">
            حالة الاتصال الحالية بالمحرك المحلي:{' '}
            <span className={bridgeConnected ? 'text-amber-300' : 'text-zinc-300'}>
              {bridgeConnected
                ? 'متصل بمحرك Moviebox-API'
                : 'وضع المعاينة (TVmaze نشط — شغّل cineglass محلياً لتفعيل البث المباشر)'}
            </span>
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl bg-black/40 border border-white/[0.08] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-300">
                1. التثبيت بأمر واحد (macOS / Linux)
              </span>
              <button
                type="button"
                onClick={() => copyCommand(INSTALL_CMD, 'install')}
                className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                {copiedKey === 'install' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>نسخ</span>
                  </>
                )}
              </button>
            </div>
            <pre
              dir="ltr"
              className="mt-3 overflow-x-auto rounded-xl bg-black/60 p-3.5 text-xs text-zinc-200 font-mono"
            >
              {INSTALL_CMD}
            </pre>
          </div>

          <div className="rounded-2xl bg-black/40 border border-white/[0.08] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-300">
                2. التشغيل الفوري من أي مكان في الطرفية
              </span>
              <button
                type="button"
                onClick={() => copyCommand(RUN_CMD, 'run')}
                className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                {copiedKey === 'run' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>نسخ</span>
                  </>
                )}
              </button>
            </div>
            <pre
              dir="ltr"
              className="mt-3 overflow-x-auto rounded-xl bg-black/60 p-3.5 text-xs text-zinc-200 font-mono"
            >
              {RUN_CMD}
            </pre>
          </div>
        </div>

        <div className="mt-8 border-t border-white/[0.08] pt-8 grid gap-6 sm:grid-cols-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <Terminal className="h-4 w-4 text-amber-400" />
              <span>metadata_service.py</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              يجلب البوسترات، التقييمات، الملخصات، المواسم، والحلقات مباشرة من TVmaze API
              المجانية مع ذاكرة تخزين مؤقت سريعة.
            </p>
          </div>
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <Terminal className="h-4 w-4 text-amber-400" />
              <span>moviebox_bridge.py</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              يدير خدمة walterwhite-69/Moviebox-API في الخلفية ويستعلم عن المسارات /search
              و /episodes و /api/stream و /captions.
            </p>
          </div>
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <Terminal className="h-4 w-4 text-amber-400" />
              <span>proxy.py</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              يمرر تدفقات MP4 (مع دعم Range) ويعيد كتابة قوائم M3U8 ويحوّل ترجمات SRT
              إلى WebVTT تلقائياً دون أي أخطاء CORS.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
