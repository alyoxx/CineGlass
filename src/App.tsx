import { useEffect, useMemo, useState } from 'react';
import { DetailSheet, type PlaybackStartPayload } from './components/DetailSheet';
import { HeroCarousel } from './components/HeroCarousel';
import { MediaCard } from './components/MediaCard';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MobileInstallToast } from './components/MobileInstallToast';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TopGlassBar, type NavSection } from './components/TopGlassBar';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import type { CatalogCollection, CatalogResponse, MediaItem } from './types/media';
import {
  formatPlaybackTime,
  getContinueWatchingList,
  type PlaybackRecord,
} from './utils/playbackProgress';

interface AnimeCatalogResponse {
  trending: MediaItem[];
  top_rated: MediaItem[];
  collections: CatalogCollection[];
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('discover');
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [animeCatalog, setAnimeCatalog] = useState<AnimeCatalogResponse | null>(null);
  const [loadingAnime, setLoadingAnime] = useState(false);
  const [animeQuery, setAnimeQuery] = useState('');
  const [animeSearchResults, setAnimeSearchResults] = useState<MediaItem[] | null>(null);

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
        if (!res.ok) throw new Error('تعذر تحميل الكتالوج');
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

  useEffect(() => {
    if (activeSection !== 'anime' || animeCatalog) return;
    let active = true;
    setLoadingAnime(true);
    fetch('/api/anime/catalog')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AnimeCatalogResponse | null) => {
        if (active && data) setAnimeCatalog(data);
      })
      .finally(() => {
        if (active) setLoadingAnime(false);
      });
    return () => {
      active = false;
    };
  }, [activeSection, animeCatalog]);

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

  const handleAnimeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = animeQuery.trim();
    if (!q) {
      setAnimeSearchResults(null);
      return;
    }
    setLoadingAnime(true);
    try {
      const resp = await fetch(`/api/anime/search?q=${encodeURIComponent(q)}`);
      if (resp.ok) {
        const data = await resp.json();
        setAnimeSearchResults(Array.isArray(data.results) ? data.results : []);
      }
    } finally {
      setLoadingAnime(false);
    }
  };

  const heroItems = useMemo(() => {
    if (catalog?.hero_items && catalog.hero_items.length > 0) {
      return catalog.hero_items;
    }
    return catalog?.featured ? [catalog.featured] : [];
  }, [catalog]);

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col">
      <TopGlassBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onSelectMedia={setSelectedMedia}
      />

      <main className="flex-1 pb-24 md:pb-16">
        {activeSection === 'anime' ? (
          <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-6 sm:pt-8">
            <div className="glass-surface rounded-3xl p-5 sm:p-7">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                قسم الأنمي التلقائي
              </h1>
              <p className="mt-1.5 max-w-2xl text-xs sm:text-sm text-zinc-300 leading-relaxed">
                بيانات وبوسترات من AniList GraphQL بدون مفتاح API، مع استخراج تلقائي للحلقات في
                الخلفية عبر <span className="font-mono text-zinc-200">anicli-api</span>.
              </p>

              <form onSubmit={handleAnimeSearch} className="mt-4 flex flex-col sm:flex-row gap-3 max-w-xl">
                <input
                  type="text"
                  value={animeQuery}
                  onChange={(e) => {
                    setAnimeQuery(e.target.value);
                    if (!e.target.value.trim()) setAnimeSearchResults(null);
                  }}
                  placeholder="ابحث عن أنمي: Solo Leveling, Attack on Titan, Jujutsu Kaisen..."
                  className="flex-1 min-h-[44px] rounded-xl bg-white/[0.06] border border-white/[0.1] px-4 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-white px-5 py-2 text-xs sm:text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  بحث عن أنمي
                </button>
              </form>
            </div>

            {loadingAnime ? (
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                {Array.from({ length: 12 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="aspect-[2/3] rounded-2xl bg-white/[0.04] border border-white/[0.06] animate-pulse"
                  />
                ))}
              </div>
            ) : animeSearchResults ? (
              <div className="mt-8">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
                    نتائج البحث في AniList
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setAnimeQuery('');
                      setAnimeSearchResults(null);
                    }}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    العودة للقائمة
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {animeSearchResults.map((item) => (
                    <MediaCard key={item.id} item={item} onSelect={setSelectedMedia} />
                  ))}
                </div>
              </div>
            ) : (
              animeCatalog?.collections.map((col) => (
                <div key={col.id} className="mt-8 sm:mt-10">
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
                    {col.title}
                  </h2>
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                    {col.items.map((item) => (
                      <MediaCard key={item.id} item={item} onSelect={setSelectedMedia} />
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>
        ) : activeSection === 'movies' ? (
          <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-6 sm:pt-8">
            <div className="glass-surface rounded-3xl p-5 sm:p-7">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                الأفلام عبر Moviebox-API
              </h1>
              <p className="mt-2 max-w-2xl text-xs sm:text-sm text-zinc-300 leading-relaxed">
                ابحث عن أي فيلم لجلب البوستر والروابط والترجمات مباشرة من محرك{' '}
                <span className="font-mono text-zinc-200">walterwhite-69/Moviebox-API</span>.
              </p>

              <form onSubmit={handleMovieSearch} className="mt-4 flex flex-col sm:flex-row gap-3 max-w-xl">
                <input
                  type="text"
                  value={movieQuery}
                  onChange={(e) => setMovieQuery(e.target.value)}
                  placeholder="مثال: Inception, Interstellar, Dune..."
                  className="flex-1 min-h-[44px] rounded-xl bg-white/[0.06] border border-white/[0.1] px-4 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-white px-5 py-2 text-xs sm:text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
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
          <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-6 sm:pt-8">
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
            <HeroCarousel items={heroItems} onSelectMedia={setSelectedMedia} />

            {/* Continue Watching Shelf */}
            {continueWatching.length > 0 && (
              <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 mt-8 sm:mt-10">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
                    متابعة المشاهدة
                  </h2>
                </div>

                <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {continueWatching.slice(0, 6).map((rec) => {
                    if (!rec.item) return null;
                    const percent =
                      rec.duration > 0
                        ? Math.min(100, Math.max(5, Math.round((rec.time / rec.duration) * 100)))
                        : 15;
                    const label =
                      rec.season && rec.episode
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
                <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="aspect-[2/3] rounded-2xl bg-white/[0.04] border border-white/[0.06] animate-pulse"
                    />
                  ))}
                </div>
              ) : catalogError ? (
                <div className="mt-8 glass-surface rounded-2xl p-6 text-center text-sm text-zinc-300">
                  {catalogError}
                </div>
              ) : (
                catalog?.collections.map((collection) =>
                  collection.items.length > 0 ? (
                    <section key={collection.id} className="mt-9 sm:mt-11">
                      <div className="flex items-baseline justify-between gap-4">
                        <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
                          {collection.title}
                        </h2>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveSection(
                              collection.id.startsWith('anime') ? 'anime' : 'series'
                            )
                          }
                          className="min-h-[36px] px-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                        >
                          عرض الكل
                        </button>
                      </div>

                      <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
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
          <span>CineGlass · Apple TV Frosted Glass Cinema</span>
          <span>TVmaze API · AniList + anicli-api · walterwhite-69/Moviebox-API</span>
        </div>
      </footer>

      <MobileBottomNav activeSection={activeSection} onSelectSection={setActiveSection} />
      <MobileInstallToast />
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
