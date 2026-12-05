import { Check, Copy, ExternalLink, Globe, Link2, Loader2, Power, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useState } from 'react';
import { useLanguage } from '../i18n/useLanguage';

export interface TunnelStatus {
  active: boolean;
  status: 'idle' | 'installing' | 'starting' | 'active' | 'error';
  url: string | null;
  error: string | null;
  cloudflared_available?: boolean;
}

interface TunnelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStatusChange?: (status: TunnelStatus) => void;
}

export function TunnelModal({ isOpen, onClose, onStatusChange }: TunnelModalProps) {
  const { lang, t } = useLanguage();
  const [tunnel, setTunnel] = useState<TunnelStatus>({
    active: false,
    status: 'idle',
    url: null,
    error: null,
  });
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const syncStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/tunnel/status');
      if (!resp.ok) return;
      const data: TunnelStatus = await resp.json();
      setTunnel(data);
      onStatusChange?.(data);
    } catch {
      // Ignore network hiccup during poll
    }
  }, [onStatusChange]);

  useEffect(() => {
    if (!isOpen) return;
    void syncStatus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, syncStatus]);

  useEffect(() => {
    if (!isOpen) return;
    if (tunnel.status !== 'starting' && tunnel.status !== 'installing') return;
    const timer = window.setInterval(() => {
      void syncStatus();
    }, 1500);
    return () => window.clearInterval(timer);
  }, [isOpen, tunnel.status, syncStatus]);

  useEffect(() => {
    let cancelled = false;
    const url = tunnel.url;
    if (!url || !url.startsWith('https://')) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(url, {
      width: 220,
      margin: 1,
      color: { dark: '#f5f5f7', light: '#00000000' },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [tunnel.url]);

  if (!isOpen) return null;

  const handleStart = async () => {
    setBusy(true);
    try {
      const resp = await fetch('/api/tunnel/start', { method: 'POST' });
      const data: TunnelStatus = await resp.json();
      setTunnel(data);
      onStatusChange?.(data);
    } catch {
      setTunnel((prev) => ({
        ...prev,
        status: 'error',
        error: lang === 'ar' ? 'تعذر الاتصال بالخادم.' : 'Unable to reach server.',
      }));
    } finally {
      setBusy(false);
    }
  };

  const handleStop = async () => {
    setBusy(true);
    try {
      const resp = await fetch('/api/tunnel/stop', { method: 'POST' });
      const data: TunnelStatus = await resp.json();
      setTunnel(data);
      onStatusChange?.(data);
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!tunnel.url) return;
    try {
      await navigator.clipboard.writeText(tunnel.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const safeUrl = tunnel.url && tunnel.url.startsWith('https://') ? tunnel.url : null;
  const isWorking = busy || tunnel.status === 'starting' || tunnel.status === 'installing';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('tunnelTitle')}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-xl p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-elevated w-full max-w-lg overflow-hidden rounded-3xl p-6 sm:p-7 shadow-2xl shadow-black/90"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/12 border border-amber-400/30 text-amber-300 shrink-0">
              <Globe strokeWidth={1.65} className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
                {t('tunnelTitle')}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {tunnel.active ? t('tunnelActive') : t('tunnelIdle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-400 hover:bg-white/[0.12] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X strokeWidth={1.65} className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-xs sm:text-sm leading-relaxed text-zinc-300">
          {t('tunnelSubtitle')}
        </p>

        {tunnel.error && (
          <div className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-200">
            {tunnel.error}
          </div>
        )}

        {safeUrl ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-2.5 rounded-2xl border border-white/[0.1] bg-black/45 px-3.5 py-2.5">
              <Link2 strokeWidth={1.65} className="h-4 w-4 text-amber-300 shrink-0" />
              <input
                type="text"
                readOnly
                dir="ltr"
                value={safeUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full min-w-0 bg-transparent font-mono text-xs sm:text-sm text-white focus:outline-none select-all"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                {copied ? (
                  <Check strokeWidth={1.8} className="h-4 w-4 shrink-0" />
                ) : (
                  <Copy strokeWidth={1.65} className="h-4 w-4 shrink-0" />
                )}
                <span>{copied ? t('copied') : t('copyLink')}</span>
              </button>

              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-surface inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium text-zinc-100 hover:bg-white/12 transition-colors"
              >
                <ExternalLink strokeWidth={1.65} className="h-4 w-4 shrink-0" />
                <span>{t('openLink')}</span>
              </a>

              <button
                type="button"
                onClick={handleStop}
                disabled={busy}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-red-400/25 bg-red-500/12 px-4 py-2 text-xs sm:text-sm font-medium text-red-200 hover:bg-red-500/20 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Power strokeWidth={1.65} className="h-4 w-4 shrink-0" />
                <span>{t('stopTunnel')}</span>
              </button>
            </div>

            {qrDataUrl && (
              <div className="flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl bg-black/50 p-2 border border-white/[0.08]">
                  <img
                    src={qrDataUrl}
                    alt="QR Code"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-amber-300">
                    <QrCode strokeWidth={1.65} className="h-4 w-4 shrink-0" />
                    <span>{lang === 'ar' ? 'امسح بالكاميرا للفتح على الجوال' : 'Scan to open on mobile'}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    {lang === 'ar'
                      ? 'افتح الرابط على هاتفك أو التلفاز أو شاركه مباشرة عبر HTTPS مشفّر.'
                      : 'Open directly on your phone or TV over encrypted HTTPS.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-6">
            <button
              type="button"
              onClick={handleStart}
              disabled={isWorking}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-2xl bg-white px-5 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-70"
            >
              {isWorking ? (
                <>
                  <Loader2 strokeWidth={1.75} className="h-4 w-4 animate-spin shrink-0" />
                  <span>{t('startingTunnel')}</span>
                </>
              ) : (
                <>
                  <Globe strokeWidth={1.65} className="h-4 w-4 shrink-0" />
                  <span>{t('startTunnel')}</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
