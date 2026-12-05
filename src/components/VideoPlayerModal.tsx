import Hls from 'hls.js';
import { RotateCcw, X } from 'lucide-react';
import Plyr from 'plyr';
import { useEffect, useRef, useState } from 'react';
import type { MediaItem, ResolvedCaption, ResolvedStream } from '../types/media';
import {
  clearPlaybackProgress,
  formatPlaybackTime,
  getPlaybackProgress,
  savePlaybackProgress,
} from '../utils/playbackProgress';

interface VideoPlayerModalProps {
  playbackKey: string;
  itemId: string;
  item?: MediaItem;
  season?: number;
  episode?: number;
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
  playbackKey,
  itemId,
  item,
  season,
  episode,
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
  const lastSavedAtRef = useRef<number>(0);
  const hasRestoredRef = useRef<boolean>(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resumedFrom, setResumedFrom] = useState<number | null>(null);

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
    hasRestoredRef.current = false;

    const saved = getPlaybackProgress(playbackKey);
    const savedTime = saved?.time ?? 0;

    const persistNow = (force = false) => {
      if (!videoEl) return;
      const now = Date.now();
      if (!force && now - lastSavedAtRef.current < 2000) return;
      if (!Number.isFinite(videoEl.currentTime) || videoEl.currentTime < 1) return;
      lastSavedAtRef.current = now;
      savePlaybackProgress({
        key: playbackKey,
        itemId,
        time: videoEl.currentTime,
        duration: videoEl.duration || 0,
        title,
        subtitle,
        poster,
        season,
        episode,
        item,
      });
    };

    const restoreSavedPosition = () => {
      if (hasRestoredRef.current || savedTime < 5) return;
      const duration = videoEl.duration;
      if (Number.isFinite(duration) && duration > 0 && savedTime >= duration - 5) {
        return;
      }
      hasRestoredRef.current = true;
      try {
        videoEl.currentTime = savedTime;
        setResumedFrom(savedTime);
      } catch {
        // Ignore seek failure if stream isn't seekable yet
      }
    };

    const onLoadedMetadata = () => restoreSavedPosition();
    const onTimeUpdate = () => persistNow(false);
    const onPauseOrSeek = () => persistNow(true);
    const onEnded = () => {
      savePlaybackProgress({
        key: playbackKey,
        itemId,
        time: videoEl.duration || savedTime,
        duration: videoEl.duration || savedTime,
        title,
        subtitle,
        poster,
        season,
        episode,
        item,
      });
    };
    const onBeforeUnload = () => persistNow(true);

    videoEl.addEventListener('loadedmetadata', onLoadedMetadata);
    videoEl.addEventListener('canplay', onLoadedMetadata);
    videoEl.addEventListener('timeupdate', onTimeUpdate);
    videoEl.addEventListener('pause', onPauseOrSeek);
    videoEl.addEventListener('seeked', onPauseOrSeek);
    videoEl.addEventListener('ended', onEnded);
    window.addEventListener('beforeunload', onBeforeUnload);

    const hlsStream = streams.find((s) => s.format === 'hls');
    const mp4Streams = streams.filter((s) => s.format === 'mp4');

    const cleanup = () => {
      persistNow(true);
      videoEl.removeEventListener('loadedmetadata', onLoadedMetadata);
      videoEl.removeEventListener('canplay', onLoadedMetadata);
      videoEl.removeEventListener('timeupdate', onTimeUpdate);
      videoEl.removeEventListener('pause', onPauseOrSeek);
      videoEl.removeEventListener('seeked', onPauseOrSeek);
      videoEl.removeEventListener('ended', onEnded);
      window.removeEventListener('beforeunload', onBeforeUnload);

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

        restoreSavedPosition();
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

      player.on('loadedmetadata', () => restoreSavedPosition());
    }

    return cleanup;
  }, [playbackKey, itemId, item, season, episode, streams, captions, title, subtitle, poster]);

  const handleRestartFromBeginning = () => {
    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.currentTime = 0;
    }
    clearPlaybackProgress(playbackKey);
    setResumedFrom(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`مشغل الفيديو: ${title}`}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-2xl p-3 sm:p-8 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex w-full max-w-[1240px] items-center justify-between gap-3 pb-3 sm:pb-4">
        <div className="min-w-0">
          <h2 className="truncate font-display text-base sm:text-xl font-semibold text-white">
            {title}
          </h2>
          {subtitle && (
            <p className="truncate text-xs sm:text-sm text-zinc-400 mt-0.5">{subtitle}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="glass-surface flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium text-zinc-100 hover:bg-white/15 transition-colors shrink-0 cursor-pointer"
        >
          <X className="h-4 w-4" />
          <span>إغلاق</span>
        </button>
      </div>

      {resumedFrom !== null && !errorMessage && (
        <div className="mx-auto mb-3 flex w-full max-w-[1240px] flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.06] border border-white/[0.08] px-3.5 py-2 text-xs text-zinc-200">
          <span className="tabular-nums">
            تم استئناف المشاهدة تلقائياً من {formatPlaybackTime(resumedFrom)}
          </span>
          <button
            type="button"
            onClick={handleRestartFromBeginning}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>البدء من الأول</span>
          </button>
        </div>
      )}

      <div className="cineglass-player-shell mx-auto flex w-full max-w-[1240px] flex-1 items-center justify-center min-h-0">
        {errorMessage ? (
          <div className="glass-surface max-w-md rounded-2xl p-6 text-center">
            <p className="text-sm text-zinc-200">{errorMessage}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 min-h-[44px] rounded-xl bg-white px-5 py-2 text-sm font-medium text-black hover:bg-zinc-200 transition-colors cursor-pointer"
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
