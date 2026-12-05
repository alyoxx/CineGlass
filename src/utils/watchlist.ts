import type { MediaItem } from '../types/media';

const WATCHLIST_KEY = 'cineglass:watchlist:v1';

export function getWatchlist(): MediaItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isInWatchlist(itemId: string): boolean {
  return getWatchlist().some((item) => item.id === itemId);
}

export function toggleWatchlistItem(item: MediaItem): boolean {
  if (typeof window === 'undefined') return false;
  const current = getWatchlist();
  const exists = current.some((entry) => entry.id === item.id);
  const next = exists
    ? current.filter((entry) => entry.id !== item.id)
    : [item, ...current].slice(0, 60);

  try {
    window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('cineglass:watchlist-updated'));
  } catch {
    // Ignore storage error
  }
  return !exists;
}
