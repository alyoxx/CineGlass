import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Film,
  Loader2,
  Play,
  RotateCcw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { STREAMING_SOURCES, getPreferredSourceId } from '../data/streamingSources';
import { useLanguage } from '../i18n/useLanguage';
import type {
  Episode,
  MediaItem,
  ResolveResponse,
  ResolvedCaption,
  ResolvedStream,
  ShowDetails,
} from '../types/media';
import {
  buildPlaybackKey,
  clearPlaybackProgress,
  formatPlaybackTime,
  getLatestSeriesProgress,
  getPlaybackProgress,
  isPlaybackStarted,
} from '../utils/playbackProgress';
import { isInWatchlist, toggleWatchlistItem } from '../utils/watchlist';
import { MediaCard } from './MediaCard';
import type { PlayerEngineMode } from './VideoPlayerModal';

export interface PlaybackStartPayload {
  playbackKey: string;
  itemId: string;
  item: MediaItem;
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
}

interface DetailSheetProps {
  item: MediaItem;
  catalogItems?: MediaItem[];
  onClose: () => void;
  onSelectMedia?: (item: MediaItem) => void;
  onPlay: (payload: PlaybackStartPayload) => void;
}

type DetailTab = 'episodes' | 'cast' | 'similar';

const POSTER_FALLBACK = '/src/assets/images/cineglass_poster_fallback_1796438086924.jpg';
const HERO_FALLBACK = '/src/assets/images/cineglass_hero_backdrop_1796438085924.jpg';
const SPOILER_GUARD_KEY = 'cineglass:spoiler-guard:v1';

export function DetailSheet({
  item,
  catalogItems = [],
  onClose,
  onSelectMedia,
  onPlay,
}: DetailSheetProps) {
  const { lang, t } = useLanguage();
  const [details, setDetails] = useState<ShowDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(
    Boolean(
      item.tvmaze_id ||
        item.anilist_id ||
        item.imdb_id ||
        (item.media_type === 'movie' && item.subject_id)
    )
  );
  const [activeSeason, setActiveSeason] = useState<number>(1);
  const [selectedEpisode, setSelectedEpisode] = useState<Episode | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>(
    item.media_type === 'movie' ? 'similar' : 'episodes'
  );

  const [resolving, setResolving] = useState(false);
  const [resolveData, setResolveData] = useState<ResolveResponse | null>(null);

  const [showCustomStream, setShowCustomStream] = useState(false);
  const [customStreamUrl, setCustomStreamUrl] = useState('');
  const [customSubtitleUrl, setCustomSubtitleUrl] = useState('');
  const [progressTick, setProgressTick] = useState(0);
  const [bookmarked, setBookmarked] = useState<boolean>(() => isInWatchlist(item.id));

  const [spoilerGuard, setSpoilerGuard] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const raw = window.localStorage.getItem(SPOILER_GUARD_KEY);
    return raw !== '0';
  });
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [item.id]);

  useEffect(() => {
    setBookmarked(isInWatchlist(item.id));
    setActiveTab(item.media_type === 'movie' ? 'similar' : 'episodes');
    const syncWatchlist = () => setBookmarked(isInWatchlist(item.id));
    window.addEventListener('cineglass:watchlist-updated', syncWatchlist);
    return () => window.removeEventListener('cineglass:watchlist-updated', syncWatchlist);
  }, [item.id, item.media_type]);

  useEffect(() => {
    const onProgressChange = () => setProgressTick((n) => n + 1);
    window.addEventListener('cineglass:playback-updated', onProgressChange);
    return () => {
      window.removeEventListener('cineglass:playback-updated', onProgressChange);
    };
  }, []);

  useEffect(() => {
    const endpoint =
      item.media_type === 'anime' && item.anilist_id
        ? `/api/anime/${item.anilist_id}`
        : item.tvmaze_id
          ? `/api/show/${item.tvmaze_id}`
          : item.media_type === 'movie' && item.imdb_id
            ? `/api/movie/${encodeURIComponent(item.imdb_id)}`
            : item.media_type === 'movie' && item.subject_id
              ? `/api/movie/${encodeURIComponent(item.subject_id)}`
              : null;

    if (!endpoint) {
      setDetails(null);
      setLoadingDetails(false);
      return;
    }

    const controller = new AbortController();
    setLoadingDetails(true);
    fetch(endpoint, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ShowDetails | null) => {
        if (!data) return;
        setDetails(data);
        if (item.media_type === 'movie') return;
        const lastWatched = getLatestSeriesProgress(item.id);
        const preferredSeason =
          lastWatched?.season ?? data.seasons?.[0]?.number ?? data.episodes?.[0]?.season ?? 1;
        setActiveSeason(preferredSeason);
        const preferredEp =
          (lastWatched?.season && lastWatched?.episode
            ? data.episodes?.find(
                (ep) => ep.season === lastWatched.season && ep.number === lastWatched.episode
              )
            : null) ??
          data.episodes?.find((ep) => ep.season === preferredSeason) ??
          data.episodes?.[0] ??
          null;
        setSelectedEpisode(preferredEp);
      })
      .catch(() => {})
      .finally(() => setLoadingDetails(false));

    return () => controller.abort();
  }, [item.id, item.tvmaze_id, item.anilist_id, item.imdb_id, item.subject_id, item.media_type]);

  const seasonNumbers = useMemo(() => {
    if (!details) return [];
    const fromSeasons = details.seasons?.map((s) => s.number) ?? [];
    const fromEpisodes = details.episodes?.map((ep) => ep.season) ?? [];
    return Array.from(new Set([...fromSeasons, ...fromEpisodes])).sort((a, b) => a - b);
  }, [details]);

  const seasonEpisodes = useMemo(() => {
    if (!details?.episodes) return [];
    return details.episodes.filter((ep) => ep.season === activeSeason);
  }, [details, activeSeason]);

  const isEpisodic = item.media_type === 'series' || item.media_type === 'anime';

  const currentPlaybackKey = useMemo(
    () =>
      buildPlaybackKey(
        item.id,
        isEpisodic ? selectedEpisode?.season : null,
        isEpisodic ? selectedEpisode?.number : null
      ),
    [item.id, isEpisodic, selectedEpisode]
  );

  const savedProgress = useMemo(() => {
    void progressTick;
    return getPlaybackProgress(currentPlaybackKey);
  }, [currentPlaybackKey, progressTick]);

  const similarItems = useMemo(() => {
    const genreSet = new Set(item.genres.map((g) => g.toLowerCase()));
    const scored = catalogItems
      .filter((candidate) => candidate.id !== item.id)
      .map((candidate) => {
        let score = candidate.media_type === item.media_type ? 2 : 0;
        for (const g of candidate.genres) {
          if (genreSet.has(g.toLowerCase())) score += 3;
        }
        if (candidate.rating) score += candidate.rating / 10;
        return { candidate, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((entry) => entry.candidate);
    return scored;
  }, [catalogItems, item.id, item.genres, item.media_type]);

  // Background stream + TMDB/IMDb/Trailer resolution
  useEffect(() => {
    if (isEpisodic && (item.tvmaze_id || item.anilist_id) && !selectedEpisode) {
      return;
    }

    const controller = new AbortController();
    setResolving(true);

    let url = '';
    if (item.media_type === 'anime') {
      const params = new URLSearchParams({
        title: item.title,
        episode: String(selectedEpisode?.number ?? 1),
      });
      if (item.anilist_id) params.set('anilist_id', String(item.anilist_id));
      if (item.romaji_title) params.set('romaji', item.romaji_title);
      url = `/api/anime/resolve?${params.toString()}`;
    } else {
      const params = new URLSearchParams({
        title: item.title,
        media_type: item.media_type,
      });
      if (item.year) params.set('year', item.year);
      if (item.subject_id) params.set('subject_id', item.subject_id);
      if (item.tvmaze_id) params.set('tvmaze_id', String(item.tvmaze_id));
      if (details?.imdb_id || item.imdb_id) params.set('imdb_id', details?.imdb_id || item.imdb_id || '');
      if (details?.tmdb_id || item.tmdb_id) params.set('tmdb_id', details?.tmdb_id || item.tmdb_id || '');
      if (item.media_type === 'series' && selectedEpisode) {
        params.set('season', String(selectedEpisode.season));
        params.set('episode', String(selectedEpisode.number));
      }
      url = `/api/resolve?${params.toString()}`;
    }

    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ResolveResponse | null) => {
        setResolveData(data);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setResolveData(null);
        }
      })
      .finally(() => setResolving(false));

    return () => controller.abort();
  }, [item, details?.imdb_id, details?.tmdb_id, selectedEpisode, isEpisodic]);

  const display = details ?? item;
  const posterUrl = display.poster || display.poster_medium || POSTER_FALLBACK;
  const bannerUrl = display.banner || display.poster || HERO_FALLBACK;

  const resolvedTmdbId = resolveData?.tmdb_id || details?.tmdb_id || item.tmdb_id || null;
  const resolvedImdbId = resolveData?.imdb_id || details?.imdb_id || item.imdb_id || null;
  const resolvedTrailerKey =
    resolveData?.trailer_key || details?.trailer_key || item.trailer_key || null;
  const hasDirectStreams = Boolean(resolveData?.ready && resolveData.streams.length > 0);
  const canStreamCloud = Boolean(resolvedTmdbId && /^\d+$/.test(resolvedTmdbId));

  const typeLabel = (type: MediaItem['media_type']) =>
    type === 'movie' ? t('movie') : type === 'anime' ? t('animeLabel') : t('seriesLabel');

  const toggleSpoilerGuard = () => {
    setSpoilerGuard((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SPOILER_GUARD_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const launchPlayer = (
    mode: PlayerEngineMode,
    options?: { restart?: boolean; sourceId?: string }
  ) => {
    if (options?.restart) {
      clearPlaybackProgress(currentPlaybackKey);
    }
    const epLabel = selectedEpisode
      ? item.media_type === 'anime'
        ? `${t('episode')} ${selectedEpisode.number} — ${selectedEpisode.name}`
        : `${t('season')} ${selectedEpisode.season} · ${t('episode')} ${selectedEpisode.number} — ${selectedEpisode.name}`
      : display.year || undefined;

    onPlay({
      playbackKey: currentPlaybackKey,
      itemId: item.id,
      item: {
        ...display,
        tmdb_id: resolvedTmdbId,
        imdb_id: resolvedImdbId,
        trailer_key: resolvedTrailerKey,
      },
      season: selectedEpisode?.season,
      episode: selectedEpisode?.number,
      embedSeason: selectedEpisode?.embed_season ?? resolveData?.embed_season ?? selectedEpisode?.season,
      embedEpisode:
        selectedEpisode?.embed_episode ?? resolveData?.embed_episode ?? selectedEpisode?.number,
      tmdbId: resolvedTmdbId,
      imdbId: resolvedImdbId,
      trailerKey: resolvedTrailerKey,
      initialMode: mode,
      initialSourceId: options?.sourceId ?? getPreferredSourceId(),
      title: display.title,
      subtitle: epLabel,
      streams: resolveData?.streams ?? [],
      captions: resolveData?.captions ?? [],
      poster: posterUrl,
      still: selectedEpisode?.still || bannerUrl,
      episodes: details?.episodes ?? [],
    });
  };

  const handlePlayCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = customStreamUrl.trim();
    if (!trimmedUrl) return;
    const isHls = trimmedUrl.toLowerCase().includes('.m3u8');
    const stream: ResolvedStream = {
      quality: isHls ? 'Auto' : 'HD',
      format: isHls ? 'hls' : 'mp4',
      raw_url: trimmedUrl,
      proxy_url: `/api/proxy/stream?${new URLSearchParams({ url: trimmedUrl }).toString()}`,
    };
    const captions: ResolvedCaption[] = customSubtitleUrl.trim()
      ? [
          {
            lang: 'ar',
            label: lang === 'ar' ? 'الترجمة المرفقة' : 'Custom Subtitle',
            raw_url: customSubtitleUrl.trim(),
            proxy_url: `/api/proxy/subtitle?${new URLSearchParams({
              url: customSubtitleUrl.trim(),
            }).toString()}`,
            default: true,
          },
        ]
      : [];

    onPlay({
      playbackKey: currentPlaybackKey,
      itemId: item.id,
      item: display,
      season: selectedEpisode?.season,
      episode: selectedEpisode?.number,
      tmdbId: resolvedTmdbId,
      imdbId: resolvedImdbId,
      trailerKey: resolvedTrailerKey,
      initialMode: 'direct',
      title: display.title,
      subtitle: selectedEpisode ? `${t('episode')} ${selectedEpisode.number}` : undefined,
      streams: [stream],
      captions,
      poster: posterUrl,
      still: selectedEpisode?.still || bannerUrl,
      episodes: details?.episodes ?? [],
    });
  };

  const availableTabs: Array<{ id: DetailTab; label: string }> = [];
  if (isEpisodic) {
    availableTabs.push({ id: 'episodes', label: t('episodes') });
  }
  if (details?.cast && details.cast.length > 0) {
    availableTabs.push({
      id: 'cast',
      label: item.media_type === 'anime' ? t('characters') : t('cast'),
    });
  }
  if (similarItems.length > 0) {
    availableTabs.push({ id: 'similar', label: t('similar') });
  }

  return (
    <article aria-label={display.title} className="w-full bg-[#060608]">
      {/* Full-Bleed Cinema Hero Backdrop */}
      <div className="relative w-full min-h-[340px] sm:min-h-[440px] lg:min-h-[500px] overflow-hidden bg-black">
        <img
          src={bannerUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.src = HERO_FALLBACK;
          }}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-60 scale-[1.02]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060608] via-[#060608]/65 to-black/45"
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${
            lang === 'ar'
              ? 'bg-gradient-to-l from-[#060608]/85 via-transparent to-transparent'
              : 'bg-gradient-to-r from-[#060608]/85 via-transparent to-transparent'
          }`}
        />

        {/* Back Navigation Bar positioned cleanly under TopGlassBar */}
        <div className="relative z-10 mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-18 sm:pt-22">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('back')}
            className="glass-elevated inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium text-zinc-100 hover:bg-white/15 transition-colors cursor-pointer"
          >
            {lang === 'ar' ? (
              <ArrowRight strokeWidth={1.65} className="h-4 w-4 shrink-0" />
            ) : (
              <ArrowLeft strokeWidth={1.65} className="h-4 w-4 shrink-0" />
            )}
            <span>{t('back')}</span>
          </button>
        </div>
      </div>

      {/* Main Page Content */}
      <div className="relative z-10 mx-auto -mt-36 sm:-mt-44 w-full max-w-[1360px] px-4 pb-12 sm:px-6">
        <div className="flex flex-col md:flex-row gap-6 sm:gap-9 items-start">
          {/* Poster */}
          <div className="w-32 sm:w-48 lg:w-52 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-zinc-900 shadow-2xl shadow-black/80">
            <img
              src={posterUrl}
              alt={display.title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = POSTER_FALLBACK;
              }}
              className="aspect-[2/3] w-full object-cover"
            />
          </div>

          {/* Metadata & Actions */}
          <div className="flex-1 min-w-0 md:pt-10 w-full">
            <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-white [text-wrap:balance]">
              {display.title}
            </h1>

            {/* Unboxed typographic metadata */}
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-zinc-300 tabular-nums">
              <span>{typeLabel(display.media_type)}</span>
              {display.year && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{display.year}</span>
                </>
              )}
              {display.rating !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">{display.rating.toFixed(1)} ★</span>
                </>
              )}
              {display.runtime && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {display.runtime} {t('minuteShort')}
                  </span>
                </>
              )}
              {display.network && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{display.network}</span>
                </>
              )}
              {display.genres.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-zinc-400">{display.genres.slice(0, 3).join(' / ')}</span>
                </>
              )}
              {resolvedTmdbId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-zinc-400">TMDB #{resolvedTmdbId}</span>
                </>
              )}
            </div>

            {display.summary && (
              <p className="mt-3.5 max-w-2xl text-xs sm:text-[15px] leading-relaxed text-zinc-300">
                {display.summary}
              </p>
            )}

            {/* Playback CTA Row */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3">
              {resolving && !canStreamCloud ? (
                <div className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl bg-white/[0.08] border border-white/10 px-4 py-2.5 text-xs sm:text-sm text-zinc-200">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-400 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? 'جارٍ ربط المصادر وتجهيز روابط المشاهدة...'
                      : 'Resolving direct streams & 32 cloud nodes...'}
                  </span>
                </div>
              ) : (
                <>
                  {hasDirectStreams && (
                    <button
                      type="button"
                      onClick={() => launchPlayer('direct', { restart: false })}
                      className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs sm:text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer shadow-lg shadow-white/10"
                    >
                      <Play strokeWidth={1.65} className="h-4 w-4 fill-current" />
                      <span>
                        {savedProgress
                          ? `${t('resumeAt')} · ${formatPlaybackTime(savedProgress.time)}`
                          : t('watchDirect')}
                      </span>
                    </button>
                  )}

                  {canStreamCloud && (
                    <button
                      type="button"
                      onClick={() => launchPlayer('cloud')}
                      className={`inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        hasDirectStreams
                          ? 'glass-surface text-white hover:bg-white/15'
                          : 'bg-white text-black hover:bg-zinc-200 shadow-lg shadow-white/10'
                      }`}
                    >
                      <Server strokeWidth={1.65} className="h-4 w-4 shrink-0" />
                      <span>{t('watchCloud')}</span>
                    </button>
                  )}

                  {hasDirectStreams && savedProgress && (
                    <button
                      type="button"
                      onClick={() => launchPlayer('direct', { restart: true })}
                      className="glass-surface inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <RotateCcw strokeWidth={1.65} className="h-3.5 w-3.5" />
                      <span>{t('fromStart')}</span>
                    </button>
                  )}

                  {resolvedTrailerKey && (
                    <button
                      type="button"
                      onClick={() => launchPlayer('trailer')}
                      className="glass-surface inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <Film strokeWidth={1.65} className="h-4 w-4 text-amber-300 shrink-0" />
                      <span>{t('watchTrailer')}</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => toggleWatchlistItem(display)}
                className={`glass-surface inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  bookmarked
                    ? 'text-amber-300 border-amber-400/40'
                    : 'text-zinc-200 hover:bg-white/10'
                }`}
              >
                {bookmarked ? (
                  <Check strokeWidth={1.75} className="h-4 w-4 shrink-0" />
                ) : (
                  <Bookmark strokeWidth={1.65} className="h-4 w-4 shrink-0" />
                )}
                <span>{bookmarked ? t('inWatchlist') : t('addToWatchlist')}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCustomStream((v) => !v)}
                className="inline-flex min-h-[40px] items-center gap-1.5 px-2.5 text-xs font-medium text-zinc-400 hover:text-amber-300 transition-colors cursor-pointer shrink-0"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{lang === 'ar' ? 'رابط فيديو مخصص' : 'Custom Stream URL'}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    showCustomStream ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            {/* Quick Server Launcher Strip (when TMDB ID is mapped via TVmaze/AniZip/Cinemeta) */}
            {canStreamCloud && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="inline-flex items-center gap-1 text-emerald-300 me-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{lang === 'ar' ? 'تشغيل سريع محمي:' : 'Quick Shielded Nodes:'}</span>
                </span>
                {STREAMING_SOURCES.slice(0, 7).map((src) => (
                  <button
                    key={`q-${src.id}`}
                    type="button"
                    onClick={() => launchPlayer('cloud', { sourceId: src.id })}
                    className="rounded-lg bg-white/[0.05] border border-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer"
                  >
                    {src.shortName}
                    {src.tag === 'Ad-Free' && (
                      <span className="ms-1 text-emerald-300">· Ad-Free</span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {showCustomStream && (
              <form
                onSubmit={handlePlayCustom}
                className="mt-4 max-w-2xl rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3.5 grid gap-2.5 sm:grid-cols-2"
              >
                <input
                  type="url"
                  required
                  dir="ltr"
                  value={customStreamUrl}
                  onChange={(e) => setCustomStreamUrl(e.target.value)}
                  placeholder="https://.../video.m3u8 or .mp4"
                  className="min-h-[44px] rounded-xl bg-black/50 border border-white/10 px-3.5 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                />
                <input
                  type="url"
                  dir="ltr"
                  value={customSubtitleUrl}
                  onChange={(e) => setCustomSubtitleUrl(e.target.value)}
                  placeholder={lang === 'ar' ? 'اختياري: رابط ترجمة .srt / .vtt' : 'Optional .srt / .vtt URL'}
                  className="min-h-[44px] rounded-xl bg-black/50 border border-white/10 px-3.5 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                />
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white px-5 py-2 text-xs font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{t('play')}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

          {/* Segmented Navigation Tabs */}
          {availableTabs.length > 0 && (
            <div className="mt-8 border-t border-white/[0.08] pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 rounded-xl bg-white/[0.04] p-1 border border-white/[0.08]">
                  {availableTabs.map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-white text-black'
                            : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {activeTab === 'episodes' && isEpisodic && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={toggleSpoilerGuard}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        spoilerGuard
                          ? 'bg-amber-400/15 border-amber-400/35 text-amber-200'
                          : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {spoilerGuard ? (
                        <EyeOff className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Eye className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{t('spoilerGuard')}</span>
                    </button>

                    {seasonNumbers.length > 1 && (
                      <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-white/[0.04] p-1 border border-white/[0.07]">
                        {seasonNumbers.map((num) => {
                          const active = activeSeason === num;
                          return (
                            <button
                              key={num}
                              type="button"
                              onClick={() => {
                                setActiveSeason(num);
                                const first =
                                  details?.episodes?.find((ep) => ep.season === num) ?? null;
                                setSelectedEpisode(first);
                              }}
                              className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                                active
                                  ? 'bg-white text-black'
                                  : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                              }`}
                            >
                              {t('season')} {num}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Tab Panel: Episodes */}
              {activeTab === 'episodes' && isEpisodic && (
                <div className="mt-5">
                  {loadingDetails ? (
                    <div className="py-10 text-center text-sm text-zinc-400">
                      {lang === 'ar' ? 'جارٍ تحميل قائمة الحلقات...' : 'Loading episodes...'}
                    </div>
                  ) : seasonEpisodes.length === 0 ? (
                    <div className="py-10 text-center text-sm text-zinc-400">
                      {lang === 'ar' ? 'لا تتوفر حلقات مسجلة حالياً.' : 'No episodes available yet.'}
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {seasonEpisodes.map((ep) => {
                        const isSelected = selectedEpisode?.id === ep.id;
                        const epKey = buildPlaybackKey(item.id, ep.season, ep.number);
                        const epProgress = getPlaybackProgress(epKey);
                        const started = isPlaybackStarted(epKey);
                        const hideSpoiler = spoilerGuard && !started && !revealedKeys[epKey] && !isSelected;
                        const epPercent =
                          epProgress && epProgress.duration > 0
                            ? Math.min(
                                100,
                                Math.max(5, Math.round((epProgress.time / epProgress.duration) * 100))
                              )
                            : 0;

                        return (
                          <button
                            key={ep.id}
                            type="button"
                            onClick={() => {
                              setRevealedKeys((prev) => ({ ...prev, [epKey]: true }));
                              setSelectedEpisode(ep);
                            }}
                            className={`group flex items-start gap-3.5 rounded-2xl p-3 text-start transition-colors cursor-pointer border min-h-[76px] ${
                              isSelected
                                ? 'bg-white/[0.11] border-amber-400/50'
                                : 'bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.07]'
                            }`}
                          >
                            <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-xl bg-zinc-900">
                              <img
                                src={ep.still || posterUrl}
                                alt={ep.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.src = POSTER_FALLBACK;
                                }}
                                className={`h-full w-full object-cover transition duration-300 ${
                                  hideSpoiler ? 'blur-md scale-110 opacity-70' : ''
                                }`}
                              />
                              {hideSpoiler && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/35 text-[10px] font-medium text-zinc-200">
                                  {t('revealSpoiler')}
                                </div>
                              )}
                              {epPercent > 0 && (
                                <div className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-black/60">
                                  <div
                                    className="h-full rounded-full bg-amber-400"
                                    style={{ width: `${epPercent}%` }}
                                  />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs text-amber-300 tabular-nums">
                                {t('episode')} {ep.number}
                                {ep.runtime ? ` · ${ep.runtime} ${t('minuteShort')}` : ''}
                                {epProgress ? ` · ${formatPlaybackTime(epProgress.time)}` : ''}
                              </div>
                              <div className="mt-0.5 truncate text-sm font-medium text-white">
                                {ep.name}
                              </div>
                              {ep.summary && (
                                <p
                                  className={`mt-1 line-clamp-2 text-xs leading-relaxed ${
                                    hideSpoiler
                                      ? 'blur-[4px] select-none text-zinc-500'
                                      : 'text-zinc-400'
                                  }`}
                                >
                                  {ep.summary}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Tab Panel: Cast */}
              {activeTab === 'cast' && details?.cast && details.cast.length > 0 && (
                <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {details.cast.slice(0, 12).map((member) => (
                    <div
                      key={`${member.name}-${member.character}`}
                      className="flex items-center gap-3 rounded-2xl bg-white/[0.03] border border-white/[0.06] p-2.5"
                    >
                      <img
                        src={member.photo || POSTER_FALLBACK}
                        alt={member.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = POSTER_FALLBACK;
                        }}
                        className="h-11 w-11 rounded-full object-cover bg-zinc-900 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-zinc-100">
                          {member.name}
                        </div>
                        <div className="truncate text-[11px] text-zinc-400">{member.character}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Tab Panel: Similar / More Like This */}
              {activeTab === 'similar' && similarItems.length > 0 && (
                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {similarItems.map((sim) => (
                    <MediaCard
                      key={`sim-${sim.id}`}
                      item={sim}
                      onSelect={(chosen) => {
                        if (onSelectMedia) {
                          onSelectMedia(chosen);
                        }
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </article>
  );
}
