import Hls from 'hls.js';
import {
  AlertTriangle,
  Captions,
  ChevronDown,
  ExternalLink,
  FastForward,
  Film,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Unlock,
  X,
} from 'lucide-react';
import Plyr from 'plyr';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  STREAMING_SOURCES,
  buildSourceEmbedUrl,
  buildYouTubeTrailerUrl,
  getPreferredSourceId,
  setPreferredSourceId,
  type StreamingSource,
} from '../data/streamingSources';
import { useLanguage } from '../i18n/useLanguage';
import type { Episode, MediaItem, ResolvedCaption, ResolvedStream } from '../types/media';
import {
  clearPlaybackProgress,
  formatPlaybackTime,
  getPlaybackProgress,
  savePlaybackProgress,
} from '../utils/playbackProgress';

type SubtitleSize = 'sm' | 'md' | 'lg';
export type PlayerEngineMode = 'direct' | 'cloud' | 'trailer';

interface VideoPlayerModalProps {
  playbackKey: string;
  itemId: string;
  item?: MediaItem;
  season?: number;
  episode?: number;
  embedSeason?: number | null;
  embedEpisode?: number | null;
  tmdbId?: string | null;
  imdbId?: string | null;
  trailerKey?: string | null;
  initialMode?: PlayerEngineMode;
  initialSourceId?: string;
  title: string;
  subtitle?: string;
  streams: ResolvedStream[];
  captions: ResolvedCaption[];
  poster?: string | null;
  still?: string | null;
  episodes?: Episode[];
  onSelectEpisode?: (ep: Episode) => Promise<void> | void;
  onClose: () => void;
}

const SUB_SIZE_KEY = 'cineglass:sub-size:v1';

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
  embedSeason,
  embedEpisode,
  tmdbId,
  trailerKey,
  initialMode,
  initialSourceId,
  title,
  subtitle,
  streams,
  captions,
  poster,
  still,
  episodes = [],
  onSelectEpisode,
  onClose,
}: VideoPlayerModalProps) {
  const { lang, t } = useLanguage();
  const videoRef = useRef<HTMLVideoElement>(null);
  const plyrRef = useRef<Plyr | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const lastSavedAtRef = useRef<number>(0);
  const hasRestoredRef = useRef<boolean>(false);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);

  const hasDirectStreams = streams.length > 0;
  const hasCloudEmbed = Boolean(tmdbId && /^\d+$/.test(tmdbId));
  const hasTrailer = Boolean(trailerKey);

  const resolvedDefaultMode: PlayerEngineMode = useMemo(() => {
    if (initialMode === 'direct' && hasDirectStreams) return 'direct';
    if (initialMode === 'trailer' && hasTrailer) return 'trailer';
    if (initialMode === 'cloud' && hasCloudEmbed) return 'cloud';
    if (hasDirectStreams) return 'direct';
    if (hasCloudEmbed) return 'cloud';
    return 'trailer';
  }, [initialMode, hasDirectStreams, hasCloudEmbed, hasTrailer]);

  const [engineMode, setEngineMode] = useState<PlayerEngineMode>(resolvedDefaultMode);
  const [activeSourceId, setActiveSourceId] = useState<string>(
    () => initialSourceId || getPreferredSourceId()
  );
  const [adShieldEnabled, setAdShieldEnabled] = useState<boolean>(true);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [showAllSourcesDrawer, setShowAllSourcesDrawer] = useState<boolean>(false);
  const [popupInterceptCount, setPopupInterceptCount] = useState<number>(0);
  const [popupAlertVisible, setPopupAlertVisible] = useState<boolean>(false);
  const [iframeLoading, setIframeLoading] = useState<boolean>(true);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resumedFrom, setResumedFrom] = useState<number | null>(null);
  const [touchLocked, setTouchLocked] = useState(false);
  const [seekFeedback, setSeekFeedback] = useState<{ side: 'left' | 'right'; label: string } | null>(
    null
  );

  const [showSubSettings, setShowSubSettings] = useState(false);
  const [subSize, setSubSize] = useState<SubtitleSize>(() => {
    if (typeof window === 'undefined') return 'md';
    const stored = window.localStorage.getItem(SUB_SIZE_KEY);
    return stored === 'sm' || stored === 'lg' ? stored : 'md';
  });
  const [subOffset, setSubOffset] = useState(0);

  const [switchingEp, setSwitchingEp] = useState(false);
  const [nextCountdown, setNextCountdown] = useState<number | null>(null);
  const [countdownCancelled, setCountdownCancelled] = useState(false);

  const activeSource: StreamingSource = useMemo(
    () => STREAMING_SOURCES.find((s) => s.id === activeSourceId) ?? STREAMING_SOURCES[0],
    [activeSourceId]
  );

  const cloudEmbedUrl = useMemo(() => {
    if (!tmdbId) return '';
    const mediaType = item?.media_type ?? 'movie';
    const targetSeason = embedSeason ?? season ?? 1;
    const targetEpisode = embedEpisode ?? episode ?? 1;
    return buildSourceEmbedUrl(activeSource, tmdbId, mediaType, targetSeason, targetEpisode);
  }, [tmdbId, item?.media_type, embedSeason, season, embedEpisode, episode, activeSource]);

  const trailerUrl = useMemo(
    () => (trailerKey ? buildYouTubeTrailerUrl(trailerKey) : ''),
    [trailerKey]
  );

  useEffect(() => {
    setEngineMode(resolvedDefaultMode);
  }, [resolvedDefaultMode]);

  useEffect(() => {
    if (initialSourceId && STREAMING_SOURCES.some((s) => s.id === initialSourceId)) {
      setActiveSourceId(initialSourceId);
    }
  }, [initialSourceId]);

  const currentEpIndex = useMemo(() => {
    if (!episodes || episodes.length === 0 || episode === undefined) return -1;
    return episodes.findIndex(
      (ep) => ep.number === episode && (season === undefined || ep.season === season)
    );
  }, [episodes, season, episode]);

  const prevEpisode = currentEpIndex > 0 ? episodes[currentEpIndex - 1] : null;
  const nextEpisode =
    currentEpIndex >= 0 && currentEpIndex + 1 < episodes.length
      ? episodes[currentEpIndex + 1]
      : null;

  const handleSwitchEpisode = useCallback(
    async (targetEp: Episode | null) => {
      if (!targetEp || !onSelectEpisode || switchingEp) return;
      setSwitchingEp(true);
      setNextCountdown(null);
      try {
        await onSelectEpisode(targetEp);
      } finally {
        setSwitchingEp(false);
      }
    },
    [onSelectEpisode, switchingEp]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Save a recent Continue Watching stamp whenever cloud mode plays an item/episode
  useEffect(() => {
    if (engineMode !== 'cloud' || !cloudEmbedUrl) return;
    setIframeLoading(true);
    savePlaybackProgress({
      key: playbackKey,
      itemId,
      time: 60,
      duration: 2400,
      title,
      subtitle,
      poster,
      still,
      season,
      episode,
      item,
    });
  }, [engineMode, cloudEmbedUrl, reloadNonce, playbackKey, itemId, title, subtitle, poster, still, season, episode, item]);

  // Detect popup focus steals when sandbox is relaxed on third-party nodes
  useEffect(() => {
    if (engineMode !== 'cloud') return;
    const onWindowBlur = () => {
      const activeEl = document.activeElement;
      if (activeEl && activeEl.tagName === 'IFRAME' && !adShieldEnabled) {
        setPopupInterceptCount((c) => c + 1);
        setPopupAlertVisible(true);
        window.setTimeout(() => setPopupAlertVisible(false), 4500);
      }
    };
    window.addEventListener('blur', onWindowBlur);
    return () => window.removeEventListener('blur', onWindowBlur);
  }, [engineMode, adShieldEnabled]);

  useEffect(() => {
    setNextCountdown(null);
    setCountdownCancelled(false);
    setResumedFrom(null);
    setSubOffset(0);
    setSwitchingEp(false);
  }, [playbackKey]);

  useEffect(() => {
    if (nextCountdown === null) return;
    if (nextCountdown <= 0) {
      void handleSwitchEpisode(nextEpisode);
      return;
    }
    const timer = window.setTimeout(() => {
      setNextCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [nextCountdown, handleSwitchEpisode, nextEpisode]);

  const nextCountdownRef = useRef<number | null>(nextCountdown);
  nextCountdownRef.current = nextCountdown;
  const countdownCancelledRef = useRef<boolean>(countdownCancelled);
  countdownCancelledRef.current = countdownCancelled;
  const nextEpisodeRef = useRef<Episode | null>(nextEpisode);
  nextEpisodeRef.current = nextEpisode;
  const onSelectEpisodeRef = useRef(onSelectEpisode);
  onSelectEpisodeRef.current = onSelectEpisode;

  useEffect(() => {
    if (engineMode !== 'direct') return;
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
        still,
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
    const onTimeUpdate = () => {
      persistNow(false);
      if (
        nextEpisodeRef.current &&
        onSelectEpisodeRef.current &&
        !countdownCancelledRef.current &&
        nextCountdownRef.current === null &&
        Number.isFinite(videoEl.duration) &&
        videoEl.duration > 40 &&
        videoEl.duration - videoEl.currentTime <= 10 &&
        videoEl.duration - videoEl.currentTime > 0.5
      ) {
        setNextCountdown(10);
      }
    };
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
        still,
        season,
        episode,
        item,
      });
      if (nextEpisodeRef.current && onSelectEpisodeRef.current && !countdownCancelledRef.current) {
        setNextCountdown((prev) => (prev === null ? 5 : prev));
      }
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
          setErrorMessage(
            lang === 'ar'
              ? 'تعذر تحميل بث HLS المباشر. يمكنك التبديل إلى سيرفرات السحابة بالأعلى.'
              : 'Direct HLS stream failed. Try switching to Cloud Servers above.'
          );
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
        existingTracks.forEach((tr) => tr.remove());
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
  }, [
    engineMode,
    playbackKey,
    itemId,
    item,
    season,
    episode,
    streams,
    captions,
    title,
    subtitle,
    poster,
    still,
    lang,
  ]);

  const handleRestartFromBeginning = () => {
    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.currentTime = 0;
    }
    clearPlaybackProgress(playbackKey);
    setResumedFrom(null);
  };

  const handleSkipIntro = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const target = Math.min(videoEl.duration || Infinity, videoEl.currentTime + 85);
    videoEl.currentTime = target;
  };

  const handleSubSizeChange = (size: SubtitleSize) => {
    setSubSize(size);
    try {
      window.localStorage.setItem(SUB_SIZE_KEY, size);
    } catch {
      // Ignore storage error
    }
  };

  const shiftSubtitles = (delta: number) => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const tracks = videoEl.textTracks;
    for (let i = 0; i < tracks.length; i += 1) {
      const cues = tracks[i].cues;
      if (!cues) continue;
      for (let j = 0; j < cues.length; j += 1) {
        const cue = cues[j];
        cue.startTime = Math.max(0, cue.startTime + delta);
        cue.endTime = Math.max(cue.startTime + 0.25, cue.endTime + delta);
      }
    }
    setSubOffset((prev) => Number((prev + delta).toFixed(1)));
  };

  const handleTouchAreaTap = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchLocked || !videoRef.current || engineMode !== 'direct') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.changedTouches[0]?.clientX ?? 0;
    const relX = (x - rect.left) / rect.width;
    const side: 'left' | 'right' | null = relX < 0.34 ? 'left' : relX > 0.66 ? 'right' : null;
    if (!side) return;

    const now = Date.now();
    if (lastTapRef.current && lastTapRef.current.side === side && now - lastTapRef.current.time < 280) {
      const delta = side === 'right' ? 10 : -10;
      const vid = videoRef.current;
      vid.currentTime = Math.max(0, Math.min(vid.duration || Infinity, vid.currentTime + delta));
      setSeekFeedback({ side, label: delta > 0 ? '+10s' : '-10s' });
      window.setTimeout(() => setSeekFeedback(null), 650);
      lastTapRef.current = null;
    } else {
      lastTapRef.current = { time: now, side };
    }
  };

  const handleSelectCloudSource = (src: StreamingSource) => {
    setActiveSourceId(src.id);
    setPreferredSourceId(src.id);
    setReloadNonce((n) => n + 1);
    setShowAllSourcesDrawer(false);
    setPopupAlertVisible(false);
  };

  const cueFontPx = subSize === 'sm' ? '15px' : subSize === 'lg' ? '24px' : '19px';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col bg-[#040507]/95 backdrop-blur-3xl p-2.5 sm:p-5 pt-[max(0.65rem,env(safe-area-inset-top))] pb-[max(0.65rem,env(safe-area-inset-bottom))]"
    >
      <style>{`.cineglass-player-shell video::cue { font-size: ${cueFontPx} !important; background: rgba(0, 0, 0, 0.72); color: #f5f5f7; }`}</style>

      {/* Ambient Cinema Glow Backdrop */}
      {(still || poster) && (
        <img
          src={still || poster || undefined}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15 blur-3xl scale-110"
        />
      )}

      {/* Top Frosted Apple Controls Bar */}
      <div className="relative z-20 mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-2.5 pb-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-sm sm:text-lg font-semibold text-white">
            {title}
          </h2>
          {subtitle && (
            <p className="truncate text-[11px] sm:text-xs text-zinc-400 mt-0.5">{subtitle}</p>
          )}
        </div>

        {/* Engine Mode Segmented Switcher */}
        {(Number(hasDirectStreams) + Number(hasCloudEmbed) + Number(hasTrailer)) > 1 && (
          <div className="flex items-center gap-1 rounded-xl bg-white/[0.06] p-1 border border-white/[0.09] shrink-0">
            {hasDirectStreams && (
              <button
                type="button"
                onClick={() => setEngineMode('direct')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  engineMode === 'direct'
                    ? 'bg-white text-black'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Play className="h-3 w-3 fill-current shrink-0" />
                <span>{t('directVideoTab')}</span>
              </button>
            )}
            {hasCloudEmbed && (
              <button
                type="button"
                onClick={() => setEngineMode('cloud')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  engineMode === 'cloud'
                    ? 'bg-white text-black'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Server className="h-3 w-3 shrink-0" />
                <span>{t('cloudServersTab')}</span>
              </button>
            )}
            {hasTrailer && (
              <button
                type="button"
                onClick={() => setEngineMode('trailer')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  engineMode === 'trailer'
                    ? 'bg-white text-black'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Film className="h-3 w-3 shrink-0" />
                <span>{t('trailerTab')}</span>
              </button>
            )}
          </div>
        )}

        {/* Contextual Controls */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
          {prevEpisode && onSelectEpisode && engineMode !== 'trailer' && (
            <button
              type="button"
              disabled={switchingEp}
              onClick={() => void handleSwitchEpisode(prevEpisode)}
              className="glass-surface inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/15 transition-colors cursor-pointer disabled:opacity-50"
            >
              <SkipBack className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline">{t('prevEpisode')}</span>
            </button>
          )}

          {nextEpisode && onSelectEpisode && engineMode !== 'trailer' && (
            <button
              type="button"
              disabled={switchingEp}
              onClick={() => void handleSwitchEpisode(nextEpisode)}
              className="glass-surface inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-white/15 transition-colors cursor-pointer disabled:opacity-50"
            >
              {switchingEp ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
              ) : (
                <SkipForward className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">{t('nextEpisode')}</span>
            </button>
          )}

          {engineMode === 'direct' && !errorMessage && (
            <>
              {(episode !== undefined || item?.media_type === 'anime') && (
                <button
                  type="button"
                  onClick={handleSkipIntro}
                  className="glass-surface inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <FastForward className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">{t('skipIntro')}</span>
                </button>
              )}

              {captions.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowSubSettings((v) => !v)}
                    className={`glass-surface inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      showSubSettings ? 'text-amber-300 border-amber-400/40' : 'text-zinc-200 hover:bg-white/15'
                    }`}
                  >
                    <Captions className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">{t('subtitleSettings')}</span>
                  </button>

                  {showSubSettings && (
                    <div className="glass-elevated absolute end-0 top-12 z-40 w-56 rounded-2xl p-3.5 shadow-2xl">
                      <div className="text-[11px] font-medium text-zinc-400 mb-2">
                        {t('subtitleSettings')}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 mb-3">
                        {(['sm', 'md', 'lg'] as const).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => handleSubSizeChange(sz)}
                            className={`min-h-[34px] rounded-lg text-xs font-medium uppercase cursor-pointer ${
                              subSize === sz
                                ? 'bg-white text-black'
                                : 'bg-white/[0.06] text-zinc-300 hover:bg-white/15'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => shiftSubtitles(-0.5)}
                          className="min-h-[34px] flex-1 rounded-lg bg-white/[0.06] text-xs font-mono text-zinc-200 hover:bg-white/15 cursor-pointer"
                        >
                          -0.5s
                        </button>
                        <span className="text-xs font-mono text-amber-300 tabular-nums px-1">
                          {subOffset > 0 ? `+${subOffset}s` : `${subOffset}s`}
                        </span>
                        <button
                          type="button"
                          onClick={() => shiftSubtitles(0.5)}
                          className="min-h-[34px] flex-1 rounded-lg bg-white/[0.06] text-xs font-mono text-zinc-200 hover:bg-white/15 cursor-pointer"
                        >
                          +0.5s
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setTouchLocked((v) => !v)}
                aria-label={touchLocked ? t('unlockScreen') : t('lockScreen')}
                className={`glass-surface inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer md:hidden ${
                  touchLocked ? 'text-amber-300 border-amber-400/50' : 'text-zinc-200'
                }`}
              >
                {touchLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              </button>
            </>
          )}

          {engineMode === 'cloud' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setAdShieldEnabled((v) => !v);
                  setReloadNonce((n) => n + 1);
                }}
                title={
                  lang === 'ar'
                    ? 'حظر النوافذ المنبثقة وإعادة التوجيه عبر HTML5 Sandbox'
                    : 'Block popups & ad redirects via strict iframe sandbox'
                }
                className={`glass-surface inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  adShieldEnabled
                    ? 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10'
                    : 'text-amber-200 border-amber-400/35 bg-amber-500/10'
                }`}
              >
                {adShieldEnabled ? (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {adShieldEnabled ? t('adShieldOn') : t('adShieldOff')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIframeLoading(true);
                  setReloadNonce((n) => n + 1);
                }}
                aria-label={t('reloadSource')}
                className="glass-surface inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/15 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            className="glass-surface flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs sm:text-sm font-medium text-zinc-100 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>{t('close')}</span>
          </button>
        </div>
      </div>

      {/* Resumed Notification Bar (Direct HLS/MP4 mode) */}
      {engineMode === 'direct' && resumedFrom !== null && !errorMessage && (
        <div className="relative z-20 mx-auto mb-2.5 flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.06] border border-white/[0.08] px-3.5 py-2 text-xs text-zinc-200">
          <span className="tabular-nums">
            {t('resumedFrom')} {formatPlaybackTime(resumedFrom)}
          </span>
          <button
            type="button"
            onClick={handleRestartFromBeginning}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('fromStart')}</span>
          </button>
        </div>
      )}

      {/* Popup Alert Banner when Compatibility Mode catches focus hijack */}
      {engineMode === 'cloud' && popupAlertVisible && (
        <div className="relative z-20 mx-auto mb-2.5 flex w-full max-w-[1320px] items-center justify-between gap-2 rounded-xl bg-amber-500/15 border border-amber-400/35 px-3.5 py-2 text-xs text-amber-100">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              {lang === 'ar'
                ? `تم رصد محاولة نافذة إعلانية (${popupInterceptCount}) — ننصح بتفعيل «درع المنبثقات» أو اختيار سيرفر Cinezo / Helium الخالي من الإعلانات.`
                : `Popup attempt detected (${popupInterceptCount}). Re-enable Popup Shield or switch to Cinezo / Helium (Ad-Free).`}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setAdShieldEnabled(true);
              setReloadNonce((n) => n + 1);
              setPopupAlertVisible(false);
            }}
            className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-black shrink-0 cursor-pointer"
          >
            {lang === 'ar' ? 'تفعيل الدرع' : 'Enable Shield'}
          </button>
        </div>
      )}

      {/* Main Viewport Stage */}
      <div className="cineglass-player-shell relative z-10 mx-auto flex w-full max-w-[1320px] flex-1 flex-col items-center justify-center min-h-0">
        {engineMode === 'direct' ? (
          errorMessage ? (
            <div className="glass-surface max-w-md rounded-2xl p-6 text-center">
              <p className="text-sm text-zinc-200">{errorMessage}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                {hasCloudEmbed && (
                  <button
                    type="button"
                    onClick={() => setEngineMode('cloud')}
                    className="min-h-[42px] rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200 cursor-pointer"
                  >
                    {t('watchCloud')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="glass-surface min-h-[42px] rounded-xl px-4 py-2 text-xs font-medium text-zinc-200 cursor-pointer"
                >
                  {t('close')}
                </button>
              </div>
            </div>
          ) : (
            <div
              onTouchEnd={handleTouchAreaTap}
              className="relative w-full max-h-full aspect-video rounded-2xl overflow-hidden border border-white/10 bg-black shadow-2xl"
            >
              <video
                ref={videoRef}
                playsInline
                crossOrigin="anonymous"
                poster={poster || undefined}
                className="h-full w-full"
              />

              {seekFeedback && (
                <div
                  className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-30 glass-elevated rounded-2xl px-4 py-2 text-sm font-mono font-semibold text-amber-300 ${
                    seekFeedback.side === 'left' ? 'left-6' : 'right-6'
                  }`}
                >
                  {seekFeedback.label}
                </div>
              )}

              {touchLocked && (
                <div className="absolute inset-0 z-30 flex items-end justify-end p-4 bg-transparent">
                  <button
                    type="button"
                    onClick={() => setTouchLocked(false)}
                    className="glass-elevated flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-amber-300 shadow-lg cursor-pointer"
                  >
                    <Unlock className="h-4 w-4" />
                    <span>{t('unlockScreen')}</span>
                  </button>
                </div>
              )}

              {nextCountdown !== null && nextEpisode && (
                <div className="glass-elevated absolute bottom-16 end-4 z-30 w-64 rounded-2xl p-3.5 shadow-2xl">
                  <div className="text-[11px] font-medium text-amber-300 tabular-nums">
                    {t('nextUpIn')} {nextCountdown}
                    {t('seconds')}
                  </div>
                  <div className="mt-1 truncate text-xs font-semibold text-white">
                    {t('episode')} {nextEpisode.number} — {nextEpisode.name}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSwitchEpisode(nextEpisode)}
                      className="flex-1 min-h-[36px] rounded-xl bg-white px-3 text-xs font-semibold text-black hover:bg-zinc-200 cursor-pointer"
                    >
                      {t('playNextNow')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCountdownCancelled(true);
                        setNextCountdown(null);
                      }}
                      className="min-h-[36px] rounded-xl bg-white/[0.08] px-3 text-xs text-zinc-300 hover:text-white cursor-pointer"
                    >
                      {t('cancel')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        ) : engineMode === 'trailer' && trailerUrl ? (
          <div className="relative w-full flex-1 min-h-0 flex items-center justify-center">
            <div className="relative w-full max-h-full aspect-video rounded-2xl overflow-hidden border border-white/10 bg-black shadow-2xl">
              <iframe
                key={trailerUrl}
                src={trailerUrl}
                title={`${title} Trailer`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-full w-full border-0"
              />
            </div>
          </div>
        ) : activeSource.embedType === 'external_page' ? (
          <div className="glass-surface max-w-md rounded-3xl p-6 text-center">
            <h3 className="font-display text-lg font-semibold text-white">{activeSource.name}</h3>
            <p className="mt-2 text-xs text-zinc-300 leading-relaxed">
              {lang === 'ar'
                ? 'هذا المصدر يفتح صفحة بث مستقلة ولا يدعم التضمين داخل الإطار. يمكنك فتحه مباشرة أو اختيار سيرفر آخر من الأسفل.'
                : 'This source opens as a standalone streaming page rather than an embed. Open it directly or switch nodes below.'}
            </p>
            <div className="mt-5 flex justify-center gap-2.5">
              <a
                href={cloudEmbedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white px-5 py-2 text-xs font-semibold text-black hover:bg-zinc-200 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t('openLink')}</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="relative w-full flex-1 min-h-0 flex items-center justify-center">
            <div className="relative w-full max-h-full aspect-video rounded-2xl overflow-hidden border border-white/12 bg-black shadow-2xl">
              {iframeLoading && (
                <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-black/80 text-xs text-zinc-300">
                  <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
                  <span>
                    {lang === 'ar'
                      ? `جارٍ التحميل من ${activeSource.name}...`
                      : `Connecting to ${activeSource.name}...`}
                  </span>
                </div>
              )}

              <iframe
                key={`${activeSource.id}:${cloudEmbedUrl}:${adShieldEnabled ? 's' : 'u'}:${reloadNonce}`}
                src={cloudEmbedUrl}
                title={`${title} — ${activeSource.name}`}
                onLoad={() => setIframeLoading(false)}
                sandbox={
                  adShieldEnabled
                    ? 'allow-scripts allow-same-origin allow-forms allow-presentation allow-encrypted-media'
                    : undefined
                }
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                allowFullScreen
                referrerPolicy="no-referrer"
                className="h-full w-full border-0"
              />
            </div>
          </div>
        )}

        {/* Frosted 32-Source Switcher Strip under Viewport (Cloud Mode) */}
        {engineMode === 'cloud' && hasCloudEmbed && (
          <div className="relative z-20 mt-2.5 w-full">
            <div className="glass-elevated flex items-center gap-2 rounded-2xl p-2">
              <button
                type="button"
                onClick={() => setShowAllSourcesDrawer((v) => !v)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-black hover:bg-zinc-200 transition-colors shrink-0 cursor-pointer"
              >
                <Server className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'ar' ? `السيرفرات (32)` : `Servers (32)`}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    showAllSourcesDrawer ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <div className="flex flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {STREAMING_SOURCES.slice(0, 14).map((src) => {
                  const selected = src.id === activeSource.id;
                  return (
                    <button
                      key={`bar-${src.id}`}
                      type="button"
                      onClick={() => handleSelectCloudSource(src)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-amber-400 text-black font-semibold'
                          : 'bg-white/[0.06] text-zinc-200 hover:bg-white/[0.14]'
                      }`}
                    >
                      <span>{src.shortName}</span>
                      {src.tag === 'Ad-Free' && !selected && (
                        <span className="text-[10px] text-emerald-300">· Ad-Free</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {showAllSourcesDrawer && (
              <div className="glass-elevated absolute bottom-14 inset-x-0 z-30 max-h-[48vh] overflow-y-auto rounded-2xl p-4 shadow-2xl">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="text-xs font-medium text-zinc-300">
                    {lang === 'ar'
                      ? 'إذا ظهر تنبيه Sandbox من أحد السيرفرات أو تأخر التحميل، بدّل سيرفر أو فعّل وضع التوافق المرن بالأعلى.'
                      : 'If a node requires relaxing sandbox or stalls, switch servers below or toggle Compatibility Mode above.'}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllSourcesDrawer(false)}
                    className="rounded-lg bg-white/[0.08] px-2.5 py-1 text-xs text-zinc-300 hover:text-white cursor-pointer"
                  >
                    {t('close')}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {STREAMING_SOURCES.map((src) => {
                    const selected = src.id === activeSource.id;
                    return (
                      <button
                        key={`drawer-${src.id}`}
                        type="button"
                        onClick={() => handleSelectCloudSource(src)}
                        className={`flex flex-col items-start rounded-xl border p-2.5 text-start transition-colors cursor-pointer ${
                          selected
                            ? 'bg-amber-400/20 border-amber-400 text-white'
                            : 'bg-white/[0.04] border-white/[0.08] text-zinc-200 hover:bg-white/[0.1]'
                        }`}
                      >
                        <span className="truncate w-full text-xs font-semibold">{src.name}</span>
                        <span
                          className={`mt-0.5 text-[10px] ${
                            src.tag === 'Ad-Free'
                              ? 'text-emerald-300'
                              : src.tag === 'Top Pick'
                                ? 'text-amber-300'
                                : 'text-zinc-400'
                          }`}
                        >
                          {src.tag}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
