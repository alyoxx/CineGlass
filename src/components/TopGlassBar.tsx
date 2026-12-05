import { Loader2, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { MediaItem } from '../types/media';

export type NavSection = 'discover' | 'series' | 'movies' | 'setup';

interface TopGlassBarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onSelectMedia: (item: MediaItem) => void;
}

const POSTER_FALLBACK = '/src/assets/images/cineglass_poster_fallback_1796438086924.jpg';

const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'discover', label: 'استكشاف' },
  { id: 'series', label: 'المسلسلات' },
  { id: 'movies', label: 'الأفلام' },
  { id: 'setup', label: 'التثبيت المحلي' },
];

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
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <header className="sticky top-3 z-40 mx-auto w-full max-w-[1360px] px-4 sm:px-6">
      <div className="glass-surface relative flex items-center justify-between gap-4 sm:gap-8 rounded-2xl px-5 py-3 shadow-2xl shadow-black/40">
        {/* Zone 1: Brand wordmark only */}
        <button
          type="button"
          onClick={() => onSelectSection('discover')}
          className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md"
        >
          CineGlass
        </button>

        {/* Zone 2: Clean single-line text links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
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
                  <span className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-amber-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Floating Glass Search Input */}
        <div ref={wrapperRef} className="relative w-full max-w-[280px] sm:max-w-[320px] shrink-0">
          <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.06] border border-white/[0.08] px-3.5 py-2 focus-within:border-amber-400/50 focus-within:bg-white/[0.09] transition-colors">
            <Search className="h-4 w-4 text-zinc-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
              placeholder="ابحث عن فيلم أو مسلسل..."
              aria-label="ابحث عن فيلم أو مسلسل"
              className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            {loading ? (
              <Loader2 className="h-4 w-4 text-amber-400 animate-spin shrink-0" />
            ) : query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  inputRef.current?.focus();
                }}
                aria-label="مسح البحث"
                className="text-zinc-400 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-block font-mono text-[11px] text-zinc-500 shrink-0">
                ⌘K
              </kbd>
            )}
          </div>

          {open && query.trim().length > 0 && (
            <div className="glass-elevated absolute left-0 right-0 mt-2.5 max-h-[70vh] overflow-y-auto rounded-2xl p-2 shadow-2xl shadow-black/70">
              {loading && results.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-zinc-400">
                  جارٍ البحث في TVmaze و Moviebox...
                </div>
              ) : results.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-zinc-400">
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
                        className="flex w-full items-center gap-3.5 rounded-xl p-2.5 text-right hover:bg-white/[0.08] transition-colors cursor-pointer"
                      >
                        <img
                          src={item.poster_medium || item.poster || POSTER_FALLBACK}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = POSTER_FALLBACK;
                          }}
                          className="h-14 w-10 rounded-lg object-cover bg-zinc-900 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-white">
                            {item.title}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
                            <span>{item.media_type === 'movie' ? 'فيلم' : 'مسلسل'}</span>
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

      {/* Mobile navigation strip */}
      <nav className="mt-2 flex md:hidden items-center justify-center gap-5 text-xs font-medium text-zinc-400">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectSection(item.id)}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
              activeSection === item.id ? 'text-white underline underline-offset-4 decoration-amber-400' : 'hover:text-zinc-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  );
}
