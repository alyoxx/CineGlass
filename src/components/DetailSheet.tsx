import { ChevronDown, Loader2, Play, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  Episode,
  MediaItem,
  ResolveResponse,
  ResolvedCaption,
  ResolvedStream,
  ShowDetails,
} from '../types/media';

interface DetailSheetProps {
  item: MediaItem;
  onClose: () => void;
  onPlay: (payload: {
    title: string;
    subtitle?: string;
    streams: ResolvedStream[];
    captions: ResolvedCaption[];
    poster?: string | null;
  }) => void;
}

const POSTER_FALLBACK = '/src/assets/images/cineglass_poster_fallback_1796438086924.jpg';
const HERO_FALLBACK = '/src/assets/images/cineglass_hero_backdrop_1796438085924.jpg';

export function DetailSheet({ item, onClose, onPlay }: DetailSheetProps) {
  const [details, setDetails] = useState<ShowDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(Boolean(item.tvmaze_id));
  const [activeSeason, setActiveSeason] = useState<number>(1);
  const [selectedEpisode, setSelectedEpisode] = useState<Episode | null>(null);

  const [resolving, setResolving] = useState(false);
  const [resolveData, setResolveData] = useState<ResolveResponse | null>(null);

  const [showCustomStream, setShowCustomStream] = useState(false);
  const [customStreamUrl, setCustomStreamUrl] = useState('');
  const [customSubtitleUrl, setCustomSubtitleUrl] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!item.tvmaze_id) {
      setDetails(null);
      setLoadingDetails(false);
      return;
    }

    const controller = new AbortController();
    setLoadingDetails(true);
    fetch(`/api/show/${item.tvmaze_id}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ShowDetails | null) => {
        if (!data) return;
        setDetails(data);
        const firstSeason = data.seasons?.[0]?.number ?? data.episodes?.[0]?.season ?? 1;
        setActiveSeason(firstSeason);
        const firstEp = data.episodes?.find((ep) => ep.season === firstSeason) ?? data.episodes?.[0] ?? null;
        setSelectedEpisode(firstEp);
      })
      .catch(() => {})
      .finally(() => setLoadingDetails(false));

    return () => controller.abort();
  }, [item.tvmaze_id]);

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

  // Background stream & subtitle resolution whenever selection changes
  useEffect(() => {
    const isSeries = item.media_type === 'series';
    if (isSeries && item.tvmaze_id && !selectedEpisode) {
      return;
    }

    const controller = new AbortController();
    setResolving(true);

    const params = new URLSearchParams({
      title: item.title,
      media_type: item.media_type,
    });
    if (item.year) params.set('year', item.year);
    if (item.subject_id) params.set('subject_id', item.subject_id);
    if (isSeries && selectedEpisode) {
      params.set('season', String(selectedEpisode.season));
      params.set('episode', String(selectedEpisode.number));
    }

    fetch(`/api/resolve?${params.toString()}`, { signal: controller.signal })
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
  }, [item, selectedEpisode]);

  const display = details ?? item;
  const posterUrl = display.poster || display.poster_medium || POSTER_FALLBACK;

  const handlePlayResolved = () => {
    if (!resolveData?.ready || resolveData.streams.length === 0) return;
    const epLabel = selectedEpisode
      ? `الموسم ${selectedEpisode.season} · الحلقة ${selectedEpisode.number} — ${selectedEpisode.name}`
      : display.year || undefined;
    onPlay({
      title: display.title,
      subtitle: epLabel,
      streams: resolveData.streams,
      captions: resolveData.captions,
      poster: posterUrl,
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
            label: 'الترجمة المرفقة',
            raw_url: customSubtitleUrl.trim(),
            proxy_url: `/api/proxy/subtitle?${new URLSearchParams({
              url: customSubtitleUrl.trim(),
            }).toString()}`,
            default: true,
          },
        ]
      : [];

    onPlay({
      title: display.title,
      subtitle: selectedEpisode
        ? `الموسم ${selectedEpisode.season} · الحلقة ${selectedEpisode.number}`
        : undefined,
      streams: [stream],
      captions,
      poster: posterUrl,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={display.title}
      className="fixed inset-0 z-40 overflow-y-auto bg-black/80 backdrop-blur-xl px-4 py-8 sm:px-8"
    >
      <div className="glass-surface relative mx-auto w-full max-w-[1120px] overflow-hidden rounded-3xl shadow-2xl shadow-black/70">
        {/* Atmospheric blurred header backdrop */}
        <div className="relative h-64 sm:h-80 w-full overflow-hidden bg-zinc-950">
          <img
            src={display.poster || HERO_FALLBACK}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = HERO_FALLBACK;
            }}
            className="h-full w-full object-cover opacity-40 blur-md scale-105"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#12141b] via-[#12141b]/60 to-black/30"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق التفاصيل"
            className="glass-elevated absolute left-5 top-5 flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>إغلاق</span>
          </button>
        </div>

        {/* Main Content */}
        <div className="relative -mt-32 px-6 pb-8 sm:px-10 sm:pb-10">
          <div className="flex flex-col md:flex-row gap-8 items-start">
            {/* Poster */}
            <div className="w-40 sm:w-52 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-zinc-900 shadow-2xl">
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
            <div className="flex-1 min-w-0 pt-2 md:pt-14">
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white [text-wrap:balance]">
                {display.title}
              </h1>

              {/* Unboxed typographic metadata */}
              <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-zinc-300 tabular-nums">
                <span>{display.media_type === 'movie' ? 'فيلم' : 'مسلسل'}</span>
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
                    <span>{display.runtime} دقيقة</span>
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
              </div>

              {display.summary && (
                <p className="mt-4 max-w-2xl text-sm sm:text-[15px] leading-relaxed text-zinc-300">
                  {display.summary}
                </p>
              )}

              {/* Background stream readiness & Primary Action */}
              <div className="mt-6 flex flex-wrap items-center gap-4">
                {resolving ? (
                  <div className="inline-flex items-center gap-2.5 rounded-xl bg-white/[0.08] border border-white/10 px-5 py-3 text-sm text-zinc-200">
                    <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                    <span>جارٍ تجهيز رابط الفيديو والترجمات...</span>
                  </div>
                ) : resolveData?.ready ? (
                  <>
                    <button
                      type="button"
                      onClick={handlePlayResolved}
                      className="inline-flex items-center gap-2.5 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer shadow-lg shadow-white/10"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>تشغيل</span>
                    </button>
                    <span className="text-xs sm:text-sm text-zinc-400 tabular-nums">
                      {resolveData.streams[0]?.quality}
                      {resolveData.captions.length > 0
                        ? ` · ${resolveData.captions.length} مسارات ترجمة جاهزة`
                        : ' · بث مباشر جاهز'}
                    </span>
                  </>
                ) : (
                  <div className="w-full rounded-2xl bg-white/[0.04] border border-white/[0.08] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                        {resolveData?.bridge_connected === false
                          ? 'بيانات العمل مجلوبة بنجاح من TVmaze، ولكن خدمة Moviebox-API المحلية غير متصلة حالياً لاستخراج روابط البث.'
                          : 'لم يتم العثور على رابط بث مطابق لهذا العمل في Moviebox-API.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowCustomStream((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:text-amber-200 transition-colors cursor-pointer shrink-0"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>تشغيل رابط بث مخصص</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            showCustomStream ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {showCustomStream && (
                      <form onSubmit={handlePlayCustom} className="mt-4 grid gap-3 sm:grid-cols-2">
                        <input
                          type="url"
                          required
                          dir="ltr"
                          value={customStreamUrl}
                          onChange={(e) => setCustomStreamUrl(e.target.value)}
                          placeholder="https://.../video.m3u8 or .mp4"
                          className="rounded-xl bg-black/40 border border-white/10 px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                        />
                        <input
                          type="url"
                          dir="ltr"
                          value={customSubtitleUrl}
                          onChange={(e) => setCustomSubtitleUrl(e.target.value)}
                          placeholder="اختياري: رابط ترجمة .srt أو .vtt"
                          className="rounded-xl bg-black/40 border border-white/10 px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                        />
                        <div className="sm:col-span-2 flex justify-end">
                          <button
                            type="submit"
                            className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2 text-xs font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            <span>تشغيل في المشغل المدمج</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Seasons & Episodes Section */}
          {item.media_type === 'series' && (
            <div className="mt-10 border-t border-white/[0.08] pt-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-lg font-semibold text-white">
                  المواسم والحلقات
                </h2>

                {seasonNumbers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white/[0.04] p-1 border border-white/[0.07]">
                    {seasonNumbers.map((num) => {
                      const active = activeSeason === num;
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => {
                            setActiveSeason(num);
                            const first = details?.episodes?.find((ep) => ep.season === num) ?? null;
                            setSelectedEpisode(first);
                          }}
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                            active
                              ? 'bg-white text-black'
                              : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                          }`}
                        >
                          الموسم {num}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {loadingDetails ? (
                <div className="py-10 text-center text-sm text-zinc-400">
                  جارٍ تحميل قائمة الحلقات من TVmaze...
                </div>
              ) : seasonEpisodes.length === 0 ? (
                <div className="py-10 text-center text-sm text-zinc-400">
                  لا تتوفر حلقات مسجلة لهذا الموسم.
                </div>
              ) : (
                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {seasonEpisodes.map((ep) => {
                    const isSelected = selectedEpisode?.id === ep.id;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => setSelectedEpisode(ep)}
                        className={`group flex items-start gap-3.5 rounded-2xl p-3 text-right transition-colors cursor-pointer border ${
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
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs text-amber-300 tabular-nums">
                            الحلقة {ep.number}
                            {ep.runtime ? ` · ${ep.runtime} د` : ''}
                          </div>
                          <div className="mt-0.5 truncate text-sm font-medium text-white">
                            {ep.name}
                          </div>
                          {ep.summary && (
                            <p className="mt-1 line-clamp-2 text-xs text-zinc-400 leading-relaxed">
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

          {/* Cast strip */}
          {details?.cast && details.cast.length > 0 && (
            <div className="mt-10 border-t border-white/[0.08] pt-8">
              <h2 className="font-display text-lg font-semibold text-white">طاقم التمثيل</h2>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                {details.cast.slice(0, 6).map((member) => (
                  <div key={`${member.name}-${member.character}`} className="flex items-center gap-3">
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
