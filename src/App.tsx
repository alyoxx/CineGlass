import { Play } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DetailSheet, type PlaybackStartPayload } from './components/DetailSheet';
import { MediaCard } from './components/MediaCard';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TopGlassBar, type NavSection } from './components/TopGlassBar';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import type { CatalogResponse, MediaItem } from './types/media';
import {
  formatPlaybackTime,
  getContinueWatchingList,
  type PlaybackRecord,
} from './utils/playbackProgress';

const HERO_BACKDROP = '/src/assets/images/cineglass_hero_backdrop_1796438085924.jpg';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('discover');
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedGenre, setSelectedGenre] = useState<string>('الكل');
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);
  const [activePlayback, setActivePlayback] = useState<PlaybackStartPayload | null>(null);
  const [continueWatching, setContinueWatching] = useState<PlaybackRecord[]>([]);

  const [movieQuery, setMovieQuery] = useState('');
  const [movieResults, setMovieResults] = useState<MediaItem[]>([]);
  const [loadingMovies, setLoadingMovies] = useState(false);

  useEffect(() => {
    const refreshContinue = () => setContinueWatching(getContinueWatchingList());
    refreshContinue();
    window.addEventListener('cineglass:playback-updated', refreshContinue);
    window.addEventListener('storage', refreshContinue);
    return () => {
      window.removeEventListener('cineglass:playback-updated', refreshContinue);
      window.removeEventListener('storage', refreshContinue);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    fetch('/api/catalog')
      .then((res) => {
        if (!res.ok) throw new Error('تعذر تحميل الكتالوج من TVmaze');
        return res.json();
      })
      .then((data: CatalogResponse) => {
        if (active) {
          setCatalog(data);
          setCatalogError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setCatalogError(err instanceof Error ? err.message : 'خطأ غير متوقع');
        }
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const availableGenres = useMemo(() => {
    if (!catalog?.trending) return ['الكل'];
    const counts = new Map<string, number>();
    for (const item of catalog.trending) {
      for (const g of item.genres) {
        counts.set(g, (counts.get(g) ?? 0) + 1);
      }
    }
    const topGenres = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([g]) => g);
    return ['الكل', ...topGenres];
  }, [catalog]);

  const filteredSeries = useMemo(() => {
    const list = catalog?.trending ?? [];
    if (selectedGenre === 'الكل') return list;
    return list.filter((item) => item.genres.includes(selectedGenre));
  }, [catalog, selectedGenre]);

  const handleMovieSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = movieQuery.trim();
    if (!q) return;
    setLoadingMovies(true);
    try {
      const resp = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      if (resp.ok) {
        const data = await resp.json();
        const items: MediaItem[] = Array.isArray(data.results) ? data.results : [];
        setMovieResults(items.filter((i) => i.media_type === 'movie'));
      }
    } finally {
      setLoadingMovies(false);
    }
  };

  const featured = catalog?.featured ?? null;

  return (
    <div className="min-h-screen bg-[#06070a] text-zinc-100 flex flex-col">
      <TopGlassBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onSelectMedia={setSelectedMedia}
      />

      <main className="flex-1 pb-24 md:pb-16">
        {activeSection === 'movies' ? (
          <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-6 sm:pt-10">
            <div className="glass-surface rounded-3xl p-5 sm:p-8">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                الأفلام عبر Moviebox-API
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-zinc-300 leading-relaxed">
                ابحث عن أي فيلم لجلب البوستر والروابط والترجمات مباشرة من محرك{' '}
                <span className="font-mono text-zinc-200">walterwhite-69/Moviebox-API</span>.
              </p>

              <form onSubmit={handleMovieSearch} className="mt-5 flex flex-col sm:flex-row gap-3 max-w-xl">
                <input
                  type="text"
                  value={movieQuery}
                  onChange={(e) => setMovieQuery(e.target.value)}
                  placeholder="مثال: Inception, Interstellar, Dune..."
                  className="flex-1 min-h-[44px] rounded-xl bg-white/[0.06] border border-white/[0.1] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  بحث عن فيلم
                </button>
              </form>

              {!catalog?.bridge_connected && (
                <p className="mt-4 text-xs text-zinc-400 leading-relaxed">
                  ملاحظة: خدمة Moviebox-API غير متصلة في هذه الجلسة. عند تشغيل الخادم محلياً
                  ستظهر نتائج الأفلام وروابط البث فوراً.
                </p>
              )}
            </div>

            {loadingMovies ? (
              <div className="py-16 text-center text-sm text-zinc-400">جارٍ البحث عن الأفلام...</div>
            ) : movieResults.length > 0 ? (
              <div className="mt-6 sm:mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                {movieResults.map((item) => (
                  <MediaCard key={item.id} item={item} onSelect={setSelectedMedia} />
                ))}
              </div>
            ) : null}
          </section>
        ) : activeSection === 'series' ? (
          <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-6 sm:pt-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                  مكتبة المسلسلات
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-zinc-400">
                  بيانات حية ومباشرة من TVmaze API بدون الحاجة لمفتاح API
                </p>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl bg-white/[0.04] p-1 border border-white/[0.08]">
                {availableGenres.map((genre) => {
                  const active = selectedGenre === genre;
                  return (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => setSelectedGenre(genre)}
                      className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-black'
                          : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {genre}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 sm:mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
              {filteredSeries.map((item) => (
                <MediaCard key={item.id} item={item} onSelect={setSelectedMedia} />
              ))}
            </div>
          </section>
        ) : (
          <>
            {/* Apple TV+ Frosted Glass Hero Spotlight */}
            <section className="mx-auto w-full max-w-[1360px] px-3 sm:px-6 pt-4 sm:pt-6">
              <div className="relative min-h-[380px] sm:min-h-[500px] w-full overflow-hidden rounded-3xl border border-white/[0.09] bg-zinc-950">
                <img
                  src={featured?.poster || HERO_BACKDROP}
                  alt={featured?.title || 'CineGlass'}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.src = HERO_BACKDROP;
                  }}
                  className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#06070a] via-[#06070a]/60 to-black/25"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-l from-[#06070a]/90 via-[#06070a]/45 to-transparent"
                />

                <div className="relative z-10 flex h-full min-h-[380px] sm:min-h-[500px] flex-col justify-end p-5 sm:p-12 max-w-2xl">
                  <div className="text-xs font-medium tracking-wide text-amber-300">
                    اختيار المنصة اليوم
                  </div>

                  <h1 className="mt-2.5 font-display text-2xl sm:text-5xl font-semibold tracking-tight text-white [text-wrap:balance]">
                    {featured ? featured.title : 'CineGlass Cinema'}
                  </h1>

                  {featured && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-zinc-300 tabular-nums">
                      <span>مسلسل</span>
                      {featured.year && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{featured.year}</span>
                        </>
                      )}
                      {featured.rating !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300">{featured.rating.toFixed(1)} ★</span>
                        </>
                      )}
                      {featured.genres.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{featured.genres.slice(0, 3).join(' / ')}</span>
                        </>
                      )}
                    </div>
                  )}

                  <p className="mt-3 line-clamp-3 text-xs sm:text-[15px] leading-relaxed text-zinc-200">
                    {featured?.summary ||
                      'واجهة مشاهدة بتصميم زجاجي حديث، تدمج بيانات TVmaze المفتوحة مع محرك البث Moviebox-API ومشغل Plyr.js + HLS.'}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => featured && setSelectedMedia(featured)}
                      disabled={!featured}
                      className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl bg-white px-5 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>عرض الحلقات والتشغيل</span>
                    </button>

                    <PWAInstallButton variant="hero" />
                  </div>
                </div>
              </div>
            </section>

            {/* Continue Watching Shelf */}
            {continueWatching.length > 0 && (
              <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 mt-10">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="font-display text-lg sm:text-2xl font-semibold text-white">
                    متابعة المشاهدة
                  </h2>
                </div>

                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {continueWatching.slice(0, 6).map((rec) => {
                    if (!rec.item) return null;
                    const percent =
                      rec.duration > 0
                        ? Math.min(100, Math.max(5, Math.round((rec.time / rec.duration) * 100)))
                        : 15;
                    const label = rec.season && rec.episode
                      ? `م${rec.season} ح${rec.episode} · ${formatPlaybackTime(rec.time)}`
                      : `استئناف · ${formatPlaybackTime(rec.time)}`;
                    return (
                      <MediaCard
                        key={rec.key}
                        item={rec.item}
                        onSelect={setSelectedMedia}
                        progressOverride={{ percent, label }}
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {/* Collections */}
            <div className="mx-auto w-full max-w-[1360px] px-4 sm:px-6">
              {loadingCatalog ? (
                <div className="mt-10 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="aspect-[2/3] rounded-2xl bg-white/[0.04] border border-white/[0.06] animate-pulse"
                    />
                  ))}
                </div>
              ) : catalogError ? (
                <div className="mt-10 glass-surface rounded-2xl p-6 text-center text-sm text-zinc-300">
                  {catalogError}
                </div>
              ) : (
                catalog?.collections.map((collection) =>
                  collection.items.length > 0 ? (
                    <section key={collection.id} className="mt-10 sm:mt-12">
                      <div className="flex items-baseline justify-between gap-4">
                        <h2 className="font-display text-lg sm:text-2xl font-semibold text-white">
                          {collection.title}
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveSection('series')}
                          className="min-h-[40px] px-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                        >
                          عرض الكل
                        </button>
                      </div>

                      <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                        {collection.items.slice(0, 6).map((item) => (
                          <MediaCard
                            key={`${collection.id}-${item.id}`}
                            item={item}
                            onSelect={setSelectedMedia}
                          />
                        ))}
                      </div>
                    </section>
                  ) : null
                )
              )}
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-white/[0.07] py-6 pb-20 md:pb-6">
        <div className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 text-xs text-zinc-500">
          <span>CineGlass · واجهة بث مفتوحة المصدر</span>
          <span>البيانات الوصفية عبر TVmaze API · البث عبر walterwhite-69/Moviebox-API</span>
        </div>
      </footer>

      <MobileBottomNav activeSection={activeSection} onSelectSection={setActiveSection} />
      <OfflineIndicator />

      {selectedMedia && (
        <DetailSheet
          item={selectedMedia}
          onClose={() => setSelectedMedia(null)}
          onPlay={(playback) => setActivePlayback(playback)}
        />
      )}

      {activePlayback && (
        <VideoPlayerModal
          playbackKey={activePlayback.playbackKey}
          itemId={activePlayback.itemId}
          item={activePlayback.item}
          season={activePlayback.season}
          episode={activePlayback.episode}
          title={activePlayback.title}
          subtitle={activePlayback.subtitle}
          streams={activePlayback.streams}
          captions={activePlayback.captions}
          poster={activePlayback.poster}
          onClose={() => setActivePlayback(null)}
        />
      )}
    </div>
  );
}
