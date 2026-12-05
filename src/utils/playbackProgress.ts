import type { MediaItem } from '../types/media';

const STORAGE_KEY = 'cineglass:playback:v1';
const MAX_ENTRIES = 80;

export interface PlaybackRecord {
  key: string;
  itemId: string;
  time: number;
  duration: number;
  updatedAt: number;
  completed: boolean;
  title: string;
  subtitle?: string;
  poster?: string | null;
  still?: string | null;
  season?: number;
  episode?: number;
  item?: MediaItem;
}

export function buildPlaybackKey(
  itemId: string,
  season?: number | null,
  episode?: number | null
): string {
  if (season && episode) {
    return `${itemId}:s${season}e${episode}`;
  }
  return itemId;
}

function readAllRecords(): Record<string, PlaybackRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllRecords(records: Record<string, PlaybackRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.values(records)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_ENTRIES);
    const trimmed: Record<string, PlaybackRecord> = {};
    for (const rec of entries) {
      trimmed[rec.key] = rec;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getPlaybackProgress(key: string): PlaybackRecord | null {
  const all = readAllRecords();
  const record = all[key];
  if (!record || record.completed || record.time < 5) {
    return null;
  }
  return record;
}

export function isPlaybackStarted(key: string): boolean {
  const all = readAllRecords();
  const record = all[key];
  return Boolean(record && (record.completed || record.time >= 5));
}

export function getLatestSeriesProgress(itemId: string): PlaybackRecord | null {
  const all = readAllRecords();
  const matching = Object.values(all)
    .filter((rec) => rec.itemId === itemId && !rec.completed && rec.time >= 5)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return matching[0] ?? null;
}

export function getContinueWatchingList(): PlaybackRecord[] {
  const all = readAllRecords();
  // Deduplicate by itemId keeping the most recently watched episode/movie
  const byItem = new Map<string, PlaybackRecord>();
  const sorted = Object.values(all)
    .filter((rec) => !rec.completed && rec.time >= 5 && rec.item)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  for (const rec of sorted) {
    if (!byItem.has(rec.itemId)) {
      byItem.set(rec.itemId, rec);
    }
  }
  return Array.from(byItem.values()).slice(0, 12);
}

export function savePlaybackProgress(input: {
  key: string;
  itemId: string;
  time: number;
  duration: number;
  title: string;
  subtitle?: string;
  poster?: string | null;
  still?: string | null;
  season?: number;
  episode?: number;
  item?: MediaItem;
}): void {
  if (!Number.isFinite(input.time) || input.time < 0) return;
  const duration = Number.isFinite(input.duration) && input.duration > 0 ? input.duration : 0;
  const completed = duration > 0 && input.time / duration >= 0.96;

  const all = readAllRecords();
  all[input.key] = {
    key: input.key,
    itemId: input.itemId,
    time: completed ? 0 : Math.floor(input.time),
    duration: Math.floor(duration),
    updatedAt: Date.now(),
    completed,
    title: input.title,
    subtitle: input.subtitle,
    poster: input.poster,
    still: input.still ?? all[input.key]?.still ?? null,
    season: input.season,
    episode: input.episode,
    item: input.item,
  };
  writeAllRecords(all);
  window.dispatchEvent(new CustomEvent('cineglass:playback-updated'));
}

export function clearPlaybackProgress(key: string): void {
  const all = readAllRecords();
  if (key in all) {
    delete all[key];
    writeAllRecords(all);
    window.dispatchEvent(new CustomEvent('cineglass:playback-updated'));
  }
}

export function formatPlaybackTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${mins}:${pad(secs)}`;
}
