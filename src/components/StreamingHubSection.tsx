import { Check, Film, Layers, Play, Search, ShieldCheck, Sparkles, Tv } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  STREAMING_SOURCES,
  getPreferredSourceId,
  setPreferredSourceId,
  type SourceTag,
} from '../data/streamingSources';
import { useLanguage } from '../i18n/useLanguage';
import type { MediaItem } from '../types/media';
import { MediaCard } from './MediaCard';

interface StreamingHubSectionProps {
  seriesItems: MediaItem[];
  animeItems: MediaItem[];
  movieItems: MediaItem[];
  onSelectMedia: (item: MediaItem) => void;
}

type LibraryFilter = 'all' | 'series' | 'anime' | 'movie';
type SourceFilter = 'all' | SourceTag;

export function StreamingHubSection({
  seriesItems,
  animeItems,
  movieItems,
  onSelectMedia,
}: StreamingHubSectionProps) {
  const { lang, t } = useLanguage();
  const [selectedSourceId, setSelectedSourceId] = useState<string>(getPreferredSourceId);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [showAllSources, setShowAllSources] = useState(false);

  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all');
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MediaItem[] | null>(null);
  const [searching, setSearching] = useState(false);

  const handleChooseSource = (id: string) => {
    setSelectedSourceId(id);
    setPreferredSourceId(id);
  };

  const filteredSources = useMemo(() => {
    const base =
      sourceFilter === 'all'
        ? STREAMING_SOURCES
        : STREAMING_SOURCES.filter((s) => s.tag === sourceFilter);
    return showAllSources ? base : base.slice(0, 12);
  }, [sourceFilter, showAllSources]);

  const totalMatchingSources = useMemo(
    () =>
      sourceFilter === 'all'
        ? STREAMING_SOURCES.length
        : STREAMING_SOURCES.filter((s) => s.tag === sourceFilter).length,
    [sourceFilter]
  );

  const combinedLibrary = useMemo(() => {
    const merged: MediaItem[] = [];
    const maxLen = Math.max(seriesItems.length, animeItems.length, movieItems.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (i < seriesItems.length) merged.push(seriesItems[i]);
      if (i < animeItems.length) merged.push(animeItems[i]);
      if (i < movieItems.length) merged.push(movieItems[i]);
    }
    const base = searchResults ?? merged;
    if (libraryFilter === 'all') return base;
    return base.filter((item) => item.media_type === libraryFilter);
  }, [seriesItems, animeItems, movieItems, searchResults, libraryFilter]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const resp = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      if (resp.ok) {
        const data = await resp.json();
        setSearchResults(Array.isArray(data.results) ? data.results : []);
      }
    } finally {
      setSearching(false);
    }
  };

  const activeSource =
    STREAMING_SOURCES.find((s) => s.id === selectedSourceId) ?? STREAMING_SOURCES[0];

  return (
    <section className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 pt-20 sm:pt-24">
      {/* Apple Glass Header Banner */}
      <div className="glass-surface relative overflow-hidden rounded-3xl p-5 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300 font-medium">
              <span>{lang === 'ar' ? '32 مصدر بث سحابي' : '32 Cloud Streaming Nodes'}</span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'ar' ? 'TVmaze بدون API' : 'Keyless TVmaze'}</span>
              <span aria-hidden="true">·</span>
              <span>AniList + AniZip</span>
            </div>
            <h1 className="mt-2 font-display text-2xl sm:text-4xl font-semibold tracking-tight text-white [text-wrap:balance]">
              {t('hubTitle')}
            </h1>
            <p className="mt-2 text-xs sm:text-[15px] text-zinc-300 leading-relaxed">
              {t('hubSubtitle')}
            </p>
          </div>

          <div className="glass-elevated rounded-2xl p-3.5 sm:px-4.5 sm:py-3 shrink-0">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{lang === 'ar' ? 'السيرفر الافتراضي النشط' : 'Active Default Server'}</span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-white">
              <span>{activeSource.name}</span>
              <span className="text-zinc-500">·</span>
              <span className="text-xs font-medium text-amber-300">{activeSource.tag}</span>
            </div>
          </div>
        </div>

        {/* Unified Multi-Engine Search */}
        <form onSubmit={handleSearch} className="mt-6 flex flex-col sm:flex-row gap-3 max-w-2xl">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) setSearchResults(null);
              }}
              placeholder={
                lang === 'ar'
                  ? 'ابحث في المسلسلات (TVmaze) والأنمي (AniList) والأفلام...'
                  : 'Search Series (TVmaze), Anime (AniList), and Movies...'
              }
              className="w-full min-h-[44px] rounded-xl bg-white/[0.06] border border-white/[0.1] ps-10 pe-4 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-white px-5 py-2 text-xs sm:text-sm font-semibold text-black hover:bg-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            {t('searchTrigger')}
          </button>
          {searchResults && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSearchResults(null);
              }}
              className="min-h-[44px] rounded-xl bg-white/[0.07] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.12] transition-colors cursor-pointer"
            >
              {t('clear')}
            </button>
          )}
        </form>
      </div>

      {/* 32 Cloud Sources Grid Selector */}
      <div className="mt-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
              {lang === 'ar'
                ? 'اختيار مصدر التشغيل الافتراضي (32 سيرفر)'
                : 'Default Cloud Stream Node (32 Sources)'}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {lang === 'ar'
                ? 'اختر أي سيرفر لاعتماده تلقائياً، ويمكنك التبديل فوراً داخل المشغل في أي لحظة.'
                : 'Pick your preferred server below; instant failover switching is always one click away inside the player.'}
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-white/[0.04] p-1 border border-white/[0.08] overflow-x-auto shrink-0">
            {(
              [
                { id: 'all', label: lang === 'ar' ? `الكل (${STREAMING_SOURCES.length})` : `All (${STREAMING_SOURCES.length})` },
                { id: 'Ad-Free', label: lang === 'ar' ? 'خالي من الإعلانات' : 'Ad-Free' },
                { id: 'Top Pick', label: lang === 'ar' ? 'الأفضل' : 'Top Pick' },
                { id: 'Might Work', label: lang === 'ar' ? 'احتياطي' : 'Failover' },
              ] as const
            ).map((tab) => {
              const active = sourceFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceFilter(tab.id)}
                  className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {filteredSources.map((src) => {
            const isSelected = src.id === selectedSourceId;
            return (
              <button
                key={src.id}
                type="button"
                onClick={() => handleChooseSource(src.id)}
                className={`group flex flex-col justify-between rounded-2xl p-3.5 text-start transition-colors cursor-pointer border ${
                  isSelected
                    ? 'bg-white/[0.11] border-amber-400/55 shadow-lg shadow-black/40'
                    : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.07]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-white">{src.name}</span>
                    {isSelected ? (
                      <Check className="h-4 w-4 text-amber-300 shrink-0" />
                    ) : (
                      <Play className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <span className={src.tag === 'Ad-Free' ? 'text-emerald-300' : 'text-amber-300'}>
                      {src.tag}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {src.sandboxed
                        ? lang === 'ar'
                          ? 'Sandbox محمي'
                          : 'Native Sandbox'
                        : lang === 'ar'
                          ? 'درع منبثقات'
                          : 'Popup-Shield'}
                    </span>
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                  {lang === 'ar' ? src.descriptionAr : src.description}
                </p>
              </button>
            );
          })}
        </div>

        {totalMatchingSources > 12 && (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllSources((v) => !v)}
              className="glass-surface min-h-[40px] rounded-xl px-5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              {showAllSources
                ? lang === 'ar'
                  ? 'عرض سيرفرات أقل'
                  : 'Show Fewer Nodes'
                : lang === 'ar'
                  ? `عرض جميع المصادر (${totalMatchingSources})`
                  : `Show All ${totalMatchingSources} Nodes`}
            </button>
          </div>
        )}
      </div>

      {/* Unified Keyless Library Grid */}
      <div className="mt-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
            {searchResults
              ? lang === 'ar'
                ? 'نتائج البحث الجاهزة للتشغيل'
                : 'Stream-Ready Search Results'
              : lang === 'ar'
                ? 'المكتبة الموحدة الجاهزة للتشغيل'
                : 'Unified Stream-Ready Library'}
          </h2>

          <div className="flex items-center gap-1 rounded-xl bg-white/[0.04] p-1 border border-white/[0.08] overflow-x-auto">
            {(
              [
                { id: 'all', label: t('all'), icon: Layers },
                { id: 'series', label: `${t('series')} (TVmaze)`, icon: Tv },
                { id: 'anime', label: `${t('anime')} (AniList)`, icon: Sparkles },
                { id: 'movie', label: t('movies'), icon: Film },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = libraryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLibraryFilter(tab.id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-black'
                      : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {searching ? (
          <div className="py-16 text-center text-sm text-zinc-400">{t('searching')}</div>
        ) : combinedLibrary.length === 0 ? (
          <div className="mt-6 glass-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
            {t('noResults')}
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
            {combinedLibrary.slice(0, 36).map((item) => (
              <MediaCard key={`hub-${item.id}`} item={item} onSelect={onSelectMedia} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
