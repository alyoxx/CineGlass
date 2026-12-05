import { Loader2, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { MediaItem } from '../types/media';

export type NavSection = 'discover' | 'series' | 'anime' | 'movies';

interface TopGlassBarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onSelectMedia: (item: MediaItem) => void;
}

const POSTER_FALLBACK = '/src/assets/images/cineglass_poster_fallback_1796438086924.jpg';

const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'discover', label: 'استكشاف' },
  { id: 'series', label: 'المسلسلات' },
  { id: 'anime', label: 'الأنمي' },
  { id: 'movies', label: 'الأفلام' },
];

function mediaTypeLabel(type: MediaItem['media_type']) {
  if (type === 'movie') return 'فيلم';
  if (type === 'anime') return 'أنمي';
  return 'مسلسل';
}

export function TopGlassBar({
  activeSection,
  onSelectSection,
  onSelectMedia,
}: TopGlassBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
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
        const resp = await fetch(`/api/search?q=${encodeURIComponent(clean)}`, {
          signal: controller.signal,
        });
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
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <header className="sticky top-2 z-30 mx-auto w-full max-w-[1360px] px-3 sm:px-6 pt-[env(safe-area-inset-top)]">
      <div className="glass-surface relative flex items-center justify-between gap-3 sm:gap-6 rounded-2xl px-3.5 sm:px-4 py-1.5 shadow-2xl shadow-black/50">
        {/* Zone 1: Compact Brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('discover')}
          className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-white whitespace-nowrap shrink-0 min-h-[36px] flex items-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md"
        >
          CineGlass
        </button>

        {/* Zone 2: Slim single-line navigation links */}
        <nav className="hidden md:flex items-center gap-5 text-[13px] font-medium">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded ${
                  active ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-[1.5px] rounded-full bg-amber-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Slim Floating Glass Search Input */}
        <div ref={wrapperRef} className="relative flex-1 md:flex-initial md:w-[270px] max-w-[300px]">
          <div className="flex items-center gap-2 rounded-xl bg-white/[0.06] border border-white/[0.08] px-3 py-1 min-h-[36px] focus-within:border-amber-400/50 focus-within:bg-white/[0.09] transition-colors">
            <Search className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
              placeholder="ابحث عن فيلم، مسلسل أو أنمي..."
              aria-label="ابحث عن فيلم، مسلسل أو أنمي"
              className="w-full min-w-0 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 text-amber-400 animate-spin shrink-0" />
            ) : query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  inputRef.current?.focus();
                }}
                aria-label="مسح البحث"
                className="flex min-h-[28px] min-w-[28px] items-center justify-center text-zinc-400 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-block font-mono text-[10px] text-zinc-500 shrink-0">
                ⌘K
              </kbd>
            )}
          </div>

          {open && query.trim().length > 0 && (
            <div className="glass-elevated fixed sm:absolute inset-x-3 sm:inset-x-auto sm:left-0 sm:right-0 top-[60px] sm:top-auto sm:mt-2 max-h-[68vh] overflow-y-auto rounded-2xl p-2 shadow-2xl shadow-black/80 z-50">
              {loading && results.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-zinc-400">
                  جارٍ البحث في AniList و TVmaze...
                </div>
              ) : results.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-zinc-400">
                  لا توجد نتائج مطابقة لـ "{query.trim()}"
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.06]">
                  {results.slice(0, 10).map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onSelectMedia(item);
                        }}
                        className="flex w-full min-h-[54px] items-center gap-3 rounded-xl p-2 text-right hover:bg-white/[0.08] transition-colors cursor-pointer"
                      >
                        <img
                          src={item.poster_medium || item.poster || POSTER_FALLBACK}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = POSTER_FALLBACK;
                          }}
                          className="h-12 w-9 rounded-lg object-cover bg-zinc-900 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs sm:text-sm font-medium text-white">
                            {item.title}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-400 tabular-nums">
                            <span>{mediaTypeLabel(item.media_type)}</span>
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
          )}
        </div>
      </div>
    </header>
  );
}
