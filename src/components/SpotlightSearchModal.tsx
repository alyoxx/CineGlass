import { Clock, Loader2, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../i18n/useLanguage';
import type { MediaItem } from '../types/media';

type SearchFilter = 'all' | 'anime' | 'series' | 'movie';

interface SpotlightSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectMedia: (item: MediaItem) => void;
}

const RECENT_KEY = 'cineglass:recent-searches:v1';
const POSTER_FALLBACK = '/src/assets/images/cineglass_poster_fallback_1796438086924.jpg';

function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(q: string): string[] {
  const clean = q.trim();
  if (!clean || typeof window === 'undefined') return readRecentSearches();
  const next = [clean, ...readRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(
    0,
    6
  );
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}

export function SpotlightSearchModal({
  isOpen,
  onClose,
  onSelectMedia,
}: SpotlightSearchModalProps) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [results, setResults] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>(readRecentSearches);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRecent(readRecentSearches());
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const clean = query.trim();
    if (!clean) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const endpoint =
          filter === 'anime'
            ? `/api/anime/search?q=${encodeURIComponent(clean)}`
            : `/api/search?q=${encodeURIComponent(clean)}`;
        const resp = await fetch(endpoint, { signal: controller.signal });
        if (resp.ok) {
          const data = await resp.json();
          setResults(Array.isArray(data.results) ? data.results : []);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, filter, isOpen]);

  const filteredResults = useMemo(() => {
    if (filter === 'all') return results;
    return results.filter((item) => item.media_type === filter);
  }, [results, filter]);

  if (!isOpen) return null;

  const filters: Array<{ id: SearchFilter; label: string }> = [
    { id: 'all', label: t('all') },
    { id: 'anime', label: t('anime') },
    { id: 'series', label: t('series') },
    { id: 'movie', label: t('movies') },
  ];

  const handleSelectItem = (item: MediaItem) => {
    if (query.trim()) {
      setRecent(saveRecentSearch(query));
    }
    onClose();
    onSelectMedia(item);
  };

  const clearRecent = () => {
    try {
      window.localStorage.removeItem(RECENT_KEY);
    } catch {
      // Ignore storage error
    }
    setRecent([]);
  };

  const typeLabel = (type: MediaItem['media_type']) =>
    type === 'anime' ? t('animeLabel') : type === 'movie' ? t('movie') : t('seriesLabel');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('searchTrigger')}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 backdrop-blur-xl px-3 pt-[max(3.5rem,env(safe-area-inset-top))] sm:pt-20 pb-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-elevated w-full max-w-2xl overflow-hidden rounded-3xl shadow-2xl shadow-black/90"
      >
        {/* Search Input Row */}
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3.5">
          <Search strokeWidth={1.65} className="h-4 w-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full min-w-0 bg-transparent text-sm sm:text-base text-white placeholder:text-zinc-500 focus:outline-none"
          />
          {loading && <Loader2 className="h-4 w-4 text-amber-400 animate-spin shrink-0" />}
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label={t('clear')}
              className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              <X strokeWidth={1.65} className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-xl bg-white/[0.07] px-3 text-xs font-medium text-zinc-300 hover:bg-white/15 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            {t('close')}
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-2.5 overflow-x-auto">
          {filters.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-black'
                    : 'text-zinc-400 hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Results / Recent Body */}
        <div className="max-h-[60vh] overflow-y-auto p-3">
          {!query.trim() ? (
            recent.length > 0 ? (
              <div className="p-2">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-medium text-zinc-400">{t('recentSearches')}</span>
                  <button
                    type="button"
                    onClick={clearRecent}
                    className="text-xs text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    {t('clear')}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recent.map((entry) => (
                    <button
                      key={entry}
                      type="button"
                      onClick={() => setQuery(entry)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/[0.08] px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.1] transition-colors cursor-pointer"
                    >
                      <Clock strokeWidth={1.65} className="h-3 w-3 text-zinc-400 shrink-0" />
                      <span>{entry}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-zinc-500">
                {t('searchPlaceholder')}
              </div>
            )
          ) : loading && filteredResults.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-400">{t('searching')}</div>
          ) : filteredResults.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-400">{t('noResults')}</div>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {filteredResults.slice(0, 14).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectItem(item)}
                    className="flex w-full min-h-[58px] items-center gap-3.5 rounded-2xl p-2 text-start hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <img
                      src={item.poster_medium || item.poster || POSTER_FALLBACK}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.src = POSTER_FALLBACK;
                      }}
                      className="h-14 w-10 rounded-xl object-cover bg-zinc-900 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-white">{item.title}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
                        <span>{typeLabel(item.media_type)}</span>
                        {item.year && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.year}</span>
                          </>
                        )}
                        {item.rating !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-300">{item.rating.toFixed(1)} ★</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
