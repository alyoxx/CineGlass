import Hls from 'hls.js';
import { X } from 'lucide-react';
import Plyr from 'plyr';
import { useEffect, useRef, useState } from 'react';
import type { ResolvedCaption, ResolvedStream } from '../types/media';

interface VideoPlayerModalProps {
  title: string;
  subtitle?: string;
  streams: ResolvedStream[];
  captions: ResolvedCaption[];
  poster?: string | null;
  onClose: () => void;
}

function parseQualityNumber(label: string): number {
  const match = label.match(/(\d{3,4})/);
  return match ? Number(match[1]) : 720;
}

export function VideoPlayerModal({
  title,
  subtitle,
  streams,
  captions,
  poster,
  onClose,
}: VideoPlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const plyrRef = useRef<Plyr | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || streams.length === 0) return;

    setErrorMessage(null);

    const hlsStream = streams.find((s) => s.format === 'hls');
    const mp4Streams = streams.filter((s) => s.format === 'mp4');

    const cleanup = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (plyrRef.current) {
        plyrRef.current.destroy();
        plyrRef.current = null;
      }
    };

    const buildTracks = (): Plyr.Track[] =>
      captions.map((cap, idx) => ({
        kind: 'captions',
        label: cap.label,
        srcLang: cap.lang,
        src: cap.proxy_url,
        default: Boolean(cap.default) || idx === 0,
      }));

    const baseControls = [
      'play-large',
      'rewind',
      'play',
      'fast-forward',
      'progress',
      'current-time',
      'duration',
      'mute',
      'volume',
      'captions',
      'settings',
      'pip',
      'airplay',
      'fullscreen',
    ];

    if (hlsStream && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
      });
      hlsRef.current = hls;

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          setErrorMessage('تعذر تحميل بث HLS. تحقق من صلاحية الرابط أو حالة الجسر المحلي.');
        }
      });

      hls.loadSource(hlsStream.proxy_url);
      hls.attachMedia(videoEl);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        const heights = Array.from(
          new Set(hls.levels.map((lvl) => lvl.height).filter((h) => h > 0))
        ).sort((a, b) => b - a);

        const qualityOptions = heights.length > 0 ? [0, ...heights] : [0];

        const player = new Plyr(videoEl, {
          controls: baseControls,
          settings: ['captions', 'quality', 'speed'],
          captions: { active: captions.length > 0, update: true, language: 'ar' },
          quality: {
            default: 0,
            options: qualityOptions,
            forced: true,
            onChange: (selected) => {
              if (selected === 0) {
                hls.currentLevel = -1;
              } else {
                const idx = hls.levels.findIndex((lvl) => lvl.height === selected);
                if (idx >= 0) hls.currentLevel = idx;
              }
            },
          },
          i18n: {
            qualityLabel: { 0: 'Auto' },
          },
        });
        plyrRef.current = player;

        // Attach tracks natively so Plyr exposes all converted WebVTT captions
        const existingTracks = videoEl.querySelectorAll('track');
        existingTracks.forEach((t) => t.remove());
        buildTracks().forEach((track) => {
          const trackEl = document.createElement('track');
          trackEl.kind = track.kind;
          trackEl.label = track.label;
          trackEl.srclang = track.srcLang || 'en';
          trackEl.src = track.src;
          if (track.default) trackEl.default = true;
          videoEl.appendChild(trackEl);
        });
      });
    } else {
      const sources = (mp4Streams.length > 0 ? mp4Streams : streams).map((s) => ({
        src: s.proxy_url,
        type: s.format === 'hls' ? 'application/vnd.apple.mpegurl' : 'video/mp4',
        size: parseQualityNumber(s.quality),
      }));

      const player = new Plyr(videoEl, {
        controls: baseControls,
        settings: ['captions', 'quality', 'speed'],
        captions: { active: captions.length > 0, update: true, language: 'ar' },
      });
      plyrRef.current = player;

      player.source = {
        type: 'video',
        title,
        poster: poster || undefined,
        sources,
        tracks: buildTracks(),
      };
    }

    return cleanup;
  }, [streams, captions, title, poster]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`مشغل الفيديو: ${title}`}
      className="fixed inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-2xl p-4 sm:p-8"
    >
      <div className="mx-auto flex w-full max-w-[1240px] items-center justify-between gap-4 pb-4">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg sm:text-xl font-semibold text-white">
            {title}
          </h2>
          {subtitle && (
            <p className="truncate text-xs sm:text-sm text-zinc-400 mt-0.5">{subtitle}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="glass-surface flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-white/15 transition-colors shrink-0 cursor-pointer"
        >
          <X className="h-4 w-4" />
          <span>إغلاق</span>
        </button>
      </div>

      <div className="cineglass-player-shell mx-auto flex w-full max-w-[1240px] flex-1 items-center justify-center min-h-0">
        {errorMessage ? (
          <div className="glass-surface max-w-md rounded-2xl p-6 text-center">
            <p className="text-sm text-zinc-200">{errorMessage}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-xl bg-white px-5 py-2 text-sm font-medium text-black hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              العودة للتفاصيل
            </button>
          </div>
        ) : (
          <div className="w-full max-h-full aspect-video rounded-2xl overflow-hidden border border-white/10 bg-black shadow-2xl">
            <video
              ref={videoRef}
              playsInline
              crossOrigin="anonymous"
              poster={poster || undefined}
              className="h-full w-full"
            />
          </div>
        )}
      </div>
    </div>
  );
}
