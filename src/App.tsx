import { Globe, Link2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ContinueWatchingCard } from './components/ContinueWatchingCard';
import { DetailSheet, type PlaybackStartPayload } from './components/DetailSheet';
import { EditorialBentoSpotlight } from './components/EditorialBentoSpotlight';
import { HeroCarousel } from './components/HeroCarousel';
import { HorizontalShelf } from './components/HorizontalShelf';
import { MediaCard } from './components/MediaCard';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MobileInstallToast } from './components/MobileInstallToast';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SpotlightSearchModal } from './components/SpotlightSearchModal';
import { StreamingHubSection } from './components/StreamingHubSection';
import { TopGlassBar, type NavSection } from './components/TopGlassBar';
import { TopTenShelf } from './components/TopTenShelf';
import { TunnelModal } from './components/TunnelModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { useLanguage } from './i18n/useLanguage';
import type {
  CatalogCollection,
  CatalogResponse,
  Episode,
  MediaItem,
  ResolveResponse,
} from './types/media';
import {
  buildPlaybackKey,
  getContinueWatchingList,
  type PlaybackRecord,
} from './utils/playbackProgress';
import { getWatchlist } from './utils/watchlist';

interface AnimeCatalogResponse {
  trending: MediaItem[];
  top_rated: MediaItem[];
  collections: CatalogCollection[];
}

export default function App() {
  const { lang, toggleLang, t } = useLanguage();
  const [activeSection, setActiveSection] = useState<NavSection>('discover');
  const [searchOpen, setSearchOpen] = useState(false);

  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [animeCatalog, setAnimeCatalog] = useState<AnimeCatalogResponse | null>(null);
  const [loadingAnime, setLoadingAnime] = useState(false);
  const [animeQuery, setAnimeQuery] = useState('');
  const [animeSearchResults, setAnimeSearchResults] = useState<MediaItem[] | null>(null);

  const [selectedGenre, setSelectedGenre] = useState<string>('ALL');
  const [discoverGenre, setDiscoverGenre] = useState<string>('ALL');
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);
  const [activePlayback, setActivePlayback] = useState<PlaybackStartPayload | null>(null);
  const [continueWatching, setContinueWatching] = useState<PlaybackRecord[]>([]);
  const [watchlistItems, setWatchlistItems] = useState<MediaItem[]>([]);

  const [movieQuery, setMovieQuery] = useState('');
  const [movieResults, setMovieResults] = useState<MediaItem[]>([]);
  const [popularMovies, setPopularMovies] = useState<MediaItem[]>([]);
  const [loadingMovies, setLoadingMovies] = useState(false);

  const [tunnelOpen, setTunnelOpen] = useState(false);
  const [tunnelActive, setTunnelActive] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const refreshContinue = () => setContinueWatching(getContinueWatchingList());
    const refreshWatchlist = () => setWatchlistItems(getWatchlist());

    refreshContinue();
    refreshWatchlist();

    window.addEventListener('cineglass:playback-updated', refreshContinue);
    window.addEventListener('cineglass:watchlist-updated', refreshWatchlist);
    window.addEventListener('storage', refreshContinue);
    window.addEventListener('storage', refreshWatchlist);
    return () => {
      window.removeEventListener('cineglass:playback-updated', refreshContinue);
      window.removeEventListener('cineglass:watchlist-updated', refreshWatchlist);
      window.removeEventListener('storage', refreshContinue);
      window.removeEventListener('storage', refreshWatchlist);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    fetch('/api/catalog')
      .then((res) => {
        if (!res.ok) throw new Error(lang === 'ar' ? 'تعذر تحميل الكتالوج' : 'Failed to load catalog');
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
          setCatalogError(err instanceof Error ? err.message : 'Unexpected error');
        }
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, [lang]);

  useEffect(() => {
    if ((activeSection !== 'anime' && activeSection !== 'hub') || animeCatalog) return;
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

  useEffect(() => {
    let active = true;
    fetch('/api/tunnel/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { active?: boolean } | null) => {
        if (active && data) setTunnelActive(Boolean(data.active));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if ((activeSection !== 'movies' && activeSection !== 'hub') || popularMovies.length > 0) return;
    let active = true;
    fetch('/api/movies/popular')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { results?: MediaItem[] } | null) => {
        if (active && Array.isArray(data?.results)) setPopularMovies(data.results);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeSection, popularMovies.length]);

  const availableGenres = useMemo(() => {
    if (!catalog?.trending) return ['ALL'];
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
    return ['ALL', ...topGenres];
  }, [catalog]);

  const filteredSeries = useMemo(() => {
    const list = catalog?.trending ?? [];
    if (selectedGenre === 'ALL') return list;
    return list.filter((item) => item.genres.includes(selectedGenre));
  }, [catalog, selectedGenre]);

  const allCatalogItems = useMemo(() => {
    const map = new Map<string, MediaItem>();
    for (const item of catalog?.trending ?? []) map.set(item.id, item);
    for (const col of catalog?.collections ?? []) {
      for (const item of col.items) map.set(item.id, item);
    }
    for (const item of animeCatalog?.trending ?? []) map.set(item.id, item);
    for (const col of animeCatalog?.collections ?? []) {
      for (const item of col.items) map.set(item.id, item);
    }
    return Array.from(map.values());
  }, [catalog, animeCatalog]);

  const discoverCollections = useMemo(() => {
    const cols = catalog?.collections ?? [];
    if (discoverGenre === 'ALL') return cols;
    return cols
      .map((col) => ({
        ...col,
        items: col.items.filter((item) => item.genres.includes(discoverGenre)),
      }))
      .filter((col) => col.items.length > 0);
  }, [catalog, discoverGenre]);

  const bentoSpotlightItems = useMemo(() => {
    const list = catalog?.trending ?? [];
    return list.slice(0, 4);
  }, [catalog]);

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

  const handlePlayNextEpisode = useCallback(
    async (nextEp: Episode) => {
      if (!activePlayback) return;
      const targetItem = activePlayback.item;
      let url = '';
      if (targetItem.media_type === 'anime') {
        const params = new URLSearchParams({
          title: targetItem.title,
          episode: String(nextEp.number),
        });
        if (targetItem.anilist_id) params.set('anilist_id', String(targetItem.anilist_id));
        if (targetItem.romaji_title) params.set('romaji', targetItem.romaji_title);
        url = `/api/anime/resolve?${params.toString()}`;
      } else {
        const params = new URLSearchParams({
          title: targetItem.title,
          media_type: targetItem.media_type,
          season: String(nextEp.season),
          episode: String(nextEp.number),
        });
        if (targetItem.year) params.set('year', targetItem.year);
        if (targetItem.subject_id) params.set('subject_id', targetItem.subject_id);
        if (targetItem.tvmaze_id) params.set('tvmaze_id', String(targetItem.tvmaze_id));
        if (targetItem.imdb_id) params.set('imdb_id', targetItem.imdb_id);
        if (activePlayback.tmdbId || targetItem.tmdb_id) {
          params.set('tmdb_id', activePlayback.tmdbId || targetItem.tmdb_id || '');
        }
        url = `/api/resolve?${params.toString()}`;
      }

      const nextKey = buildPlaybackKey(targetItem.id, nextEp.season, nextEp.number);
      const epLabel =
        targetItem.media_type === 'anime'
          ? `${t('episode')} ${nextEp.number} — ${nextEp.name}`
          : `${t('season')} ${nextEp.season} · ${t('episode')} ${nextEp.number} — ${nextEp.name}`;

      try {
        const resp = await fetch(url);
        const data: ResolveResponse | null = resp.ok ? await resp.json() : null;
        const resolvedTmdb = data?.tmdb_id || activePlayback.tmdbId || targetItem.tmdb_id || null;
        const canContinue = Boolean((data?.ready && data.streams.length > 0) || resolvedTmdb);
        if (!canContinue) return;

        setActivePlayback({
          ...activePlayback,
          playbackKey: nextKey,
          season: nextEp.season,
          episode: nextEp.number,
          embedSeason: nextEp.embed_season ?? data?.embed_season ?? nextEp.season,
          embedEpisode: nextEp.embed_episode ?? data?.embed_episode ?? nextEp.number,
          tmdbId: resolvedTmdb,
          imdbId: data?.imdb_id || activePlayback.imdbId || targetItem.imdb_id || null,
          subtitle: epLabel,
          streams: data?.streams ?? [],
          captions: data?.captions ?? [],
          still: nextEp.still || activePlayback.still,
        });
      } catch {
        if (activePlayback.tmdbId) {
          setActivePlayback({
            ...activePlayback,
            playbackKey: nextKey,
            season: nextEp.season,
            episode: nextEp.number,
            embedSeason: nextEp.embed_season ?? nextEp.season,
            embedEpisode: nextEp.embed_episode ?? nextEp.number,
            subtitle: epLabel,
            still: nextEp.still || activePlayback.still,
          });
        }
      }
    },
    [activePlayback, t]
  );

  const heroItems = useMemo(() => {
    if (catalog?.hero_items && catalog.hero_items.length > 0) {
      return catalog.hero_items;
    }
    return catalog?.featured ? [catalog.featured] : [];
  }, [catalog]);

  const handleSelectSection = useCallback((section: NavSection) => {
    setSelectedMedia(null);
    setActiveSection(section);
  }, []);

  return (
    <div className="min-h-screen bg-[#060608] text-zinc-100 flex flex-col">
      <TopGlassBar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <main className="flex-1 pb-24 md:pb-16">
        {selectedMedia ? (
          <DetailSheet
            item={selectedMedia}
            catalogItems={allCatalogItems}
            onClose={() => setSelectedMedia(null)}
            onSelectMedia={setSelectedMedia}
            onPlay={(playback) => setActivePlayback(playback)}
          />
        ) : activeSection === 'watchlist' ? (
          <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-20 sm:pt-24">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              {t('watchlist')}
            </h1>
            {watchlistItems.length === 0 ? (
              <div className="mt-6 glass-surface rounded-3xl p-8 text-center text-sm text-zinc-400">
                {t('emptyWatchlist')}
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                {watchlistItems.map((item) => (
                  <MediaCard key={`wl-${item.id}`} item={item} onSelect={setSelectedMedia} />
                ))}
              </div>
            )}
          </section>
        ) : activeSection === 'anime' ? (
          <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-20 sm:pt-24">
            <div className="glass-surface rounded-3xl p-5 sm:p-7">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                {lang === 'ar' ? 'قسم الأنمي التلقائي' : 'Automatic Anime Hub'}
              </h1>
              <p className="mt-1.5 max-w-2xl text-xs sm:text-sm text-zinc-300 leading-relaxed">
                {lang === 'ar'
                  ? 'بيانات وبوسترات من AniList GraphQL بدون مفتاح API، مع استخراج تلقائي للحلقات في الخلفية عبر anicli-api.'
                  : 'Metadata & artwork powered by AniList GraphQL with automatic async stream extraction via anicli-api.'}
              </p>

              <form
                onSubmit={handleAnimeSearch}
                className="mt-4 flex flex-col sm:flex-row gap-3 max-w-xl"
              >
                <input
                  type="text"
                  value={animeQuery}
                  onChange={(e) => {
                    setAnimeQuery(e.target.value);
                    if (!e.target.value.trim()) setAnimeSearchResults(null);
                  }}
                  placeholder="Solo Leveling, Attack on Titan, Jujutsu Kaisen..."
                  className="flex-1 min-h-[44px] rounded-xl bg-white/[0.06] border border-white/[0.1] px-4 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-white px-5 py-2 text-xs sm:text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('searchTrigger')}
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
                    {lang === 'ar' ? 'نتائج البحث في AniList' : 'AniList Search Results'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setAnimeQuery('');
                      setAnimeSearchResults(null);
                    }}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {t('clear')}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {animeSearchResults.map((item) => (
                    <MediaCard key={item.id} item={item} onSelect={setSelectedMedia} />
                  ))}
                </div>
              </div>
            ) : (
              animeCatalog?.collections.map((col, idx) => (
                <HorizontalShelf key={col.id} title={col.title}>
                  {col.items.map((item) => (
                    <div
                      key={item.id}
                      className={`snap-start shrink-0 ${
                        idx === 0 ? 'w-[240px] sm:w-[285px]' : 'w-[145px] sm:w-[175px]'
                      }`}
                    >
                      <MediaCard
                        item={item}
                        variant={idx === 0 ? 'landscape' : 'poster'}
                        onSelect={setSelectedMedia}
                      />
                    </div>
                  ))}
                </HorizontalShelf>
              ))
            )}
          </section>
        ) : activeSection === 'hub' ? (
          <StreamingHubSection
            seriesItems={catalog?.trending ?? []}
            animeItems={animeCatalog?.trending ?? []}
            movieItems={popularMovies}
            onSelectMedia={setSelectedMedia}
          />
        ) : activeSection === 'movies' ? (
          <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-20 sm:pt-24">
            <div className="glass-surface rounded-3xl p-5 sm:p-7">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                {lang === 'ar' ? 'الأفلام عبر 32 مصدراً + Moviebox' : 'Movies via 32 Sources & Moviebox'}
              </h1>
              <p className="mt-2 max-w-2xl text-xs sm:text-sm text-zinc-300 leading-relaxed">
                {lang === 'ar'
                  ? 'ابحث عن أي فيلم أو تصفّح الأفلام المختارة لتشغيلها مباشرة عبر 32 سيرفر سحابي أو بث Moviebox.'
                  : 'Browse or search any film to stream across 32 cloud nodes or direct Moviebox streams.'}
              </p>

              <form
                onSubmit={handleMovieSearch}
                className="mt-4 flex flex-col sm:flex-row gap-3 max-w-xl"
              >
                <input
                  type="text"
                  value={movieQuery}
                  onChange={(e) => setMovieQuery(e.target.value)}
                  placeholder="Inception, Interstellar, Dune..."
                  className="flex-1 min-h-[44px] rounded-xl bg-white/[0.06] border border-white/[0.1] px-4 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-white px-5 py-2 text-xs sm:text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('searchTrigger')}
                </button>
              </form>
            </div>

            {loadingMovies ? (
              <div className="py-16 text-center text-sm text-zinc-400">{t('searching')}</div>
            ) : movieResults.length > 0 ? (
              <div className="mt-6 sm:mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                {movieResults.map((item) => (
                  <MediaCard key={item.id} item={item} onSelect={setSelectedMedia} />
                ))}
              </div>
            ) : popularMovies.length > 0 ? (
              <div className="mt-8">
                <h2 className="font-display text-lg sm:text-xl font-semibold text-white mb-4">
                  {t('popularMovies')}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {popularMovies.map((item) => (
                    <MediaCard key={item.id} item={item} onSelect={setSelectedMedia} />
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        ) : activeSection === 'series' ? (
          <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-20 sm:pt-24">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                  {t('series')}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-zinc-400">
                  {lang === 'ar'
                    ? 'بيانات حية ومباشرة من TVmaze API بدون الحاجة لمفتاح API'
                    : 'Live series catalog powered by keyless TVmaze API'}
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
                      {genre === 'ALL' ? t('all') : genre}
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
            <HeroCarousel
              items={heroItems}
              onSelectMedia={setSelectedMedia}
              onOpenTunnel={() => setTunnelOpen(true)}
              tunnelActive={tunnelActive}
            />

            <div className="mx-auto w-full max-w-[1360px] px-4 sm:px-6">
              {/* Continue Watching Wide 16:9 Shelf */}
              {continueWatching.length > 0 && (
                <HorizontalShelf title={t('continueWatching')}>
                  {continueWatching.map((rec) => (
                    <ContinueWatchingCard
                      key={rec.key}
                      record={rec}
                      onSelect={setSelectedMedia}
                    />
                  ))}
                </HorizontalShelf>
              )}

              {/* Asymmetric 12-Col Bento Cinema Spotlight */}
              {!loadingCatalog && bentoSpotlightItems.length > 0 && (
                <EditorialBentoSpotlight
                  title={t('editorsSpotlight')}
                  items={bentoSpotlightItems}
                  onSelect={setSelectedMedia}
                />
              )}

              {/* Top 10 Ranked Showcase */}
              {!loadingCatalog && catalog?.trending && catalog.trending.length > 0 && (
                <TopTenShelf
                  title={t('top10')}
                  items={catalog.trending}
                  onSelect={setSelectedMedia}
                />
              )}

              {/* Interactive Mood / Genre Ribbon for Discovery Shelves */}
              {!loadingCatalog && availableGenres.length > 1 && (
                <div className="mt-10 flex items-center gap-1.5 overflow-x-auto border-b border-white/[0.07] pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {availableGenres.map((genre) => {
                    const active = discoverGenre === genre;
                    return (
                      <button
                        key={`disc-${genre}`}
                        type="button"
                        onClick={() => setDiscoverGenre(genre)}
                        className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-black'
                            : 'bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09] hover:text-white'
                        }`}
                      >
                        {genre === 'ALL' ? t('all') : genre}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Alternating Landscape & Poster Horizontal Shelves */}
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
                discoverCollections.map((collection, idx) => {
                  const useLandscape = idx % 2 === 0;
                  return (
                    <HorizontalShelf
                      key={collection.id}
                      title={collection.title}
                      actionLabel={t('viewAll')}
                      onAction={() =>
                        setActiveSection(
                          collection.id.startsWith('anime')
                            ? 'anime'
                            : collection.id.startsWith('moviebox') ||
                                collection.id.startsWith('cinemeta')
                              ? 'movies'
                              : 'series'
                        )
                      }
                    >
                      {collection.items.map((item) => (
                        <div
                          key={`${collection.id}-${item.id}`}
                          className={`snap-start shrink-0 ${
                            useLandscape
                              ? 'w-[240px] sm:w-[285px]'
                              : 'w-[145px] sm:w-[175px]'
                          }`}
                        >
                          <MediaCard
                            item={item}
                            variant={useLandscape ? 'landscape' : 'poster'}
                            onSelect={setSelectedMedia}
                          />
                        </div>
                      ))}
                    </HorizontalShelf>
                  );
                })
              )}
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-white/[0.07] py-6 pb-20 md:pb-6">
        <div className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 text-xs text-zinc-500">
          <span>CineGlass · Cinema Streaming Experience</span>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setTunnelOpen(true)}
              className={`glass-surface inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                tunnelActive
                  ? 'text-amber-200 border-amber-400/40 bg-amber-400/10'
                  : 'text-zinc-200 hover:bg-white/10'
              }`}
            >
              <Link2 strokeWidth={1.65} className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span>{t('publicAccess')}</span>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="glass-surface inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1 text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Globe strokeWidth={1.65} className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
            </button>
          </div>
        </div>
      </footer>

      <MobileBottomNav activeSection={activeSection} onSelectSection={handleSelectSection} />
      <MobileInstallToast />
      <OfflineIndicator />

      <TunnelModal
        isOpen={tunnelOpen}
        onClose={() => setTunnelOpen(false)}
        onStatusChange={(s) => setTunnelActive(Boolean(s.active))}
      />

      <SpotlightSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectMedia={setSelectedMedia}
      />

      {activePlayback && (
        <VideoPlayerModal
          playbackKey={activePlayback.playbackKey}
          itemId={activePlayback.itemId}
          item={activePlayback.item}
          season={activePlayback.season}
          episode={activePlayback.episode}
          embedSeason={activePlayback.embedSeason}
          embedEpisode={activePlayback.embedEpisode}
          tmdbId={activePlayback.tmdbId}
          imdbId={activePlayback.imdbId}
          trailerKey={activePlayback.trailerKey}
          initialMode={activePlayback.initialMode}
          initialSourceId={activePlayback.initialSourceId}
          title={activePlayback.title}
          subtitle={activePlayback.subtitle}
          streams={activePlayback.streams}
          captions={activePlayback.captions}
          poster={activePlayback.poster}
          still={activePlayback.still}
          episodes={activePlayback.episodes}
          onSelectEpisode={handlePlayNextEpisode}
          onClose={() => setActivePlayback(null)}
        />
      )}
    </div>
  );
}
