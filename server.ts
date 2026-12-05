import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;
const TVMAZE_BASE = 'https://api.tvmaze.com';
const ANILIST_URL = 'https://graphql.anilist.co';
const DEFAULT_MOVIEBOX_URL = (process.env.MOVIEBOX_API_URL || 'http://127.0.0.1:8001').replace(/\/+$/, '');

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const cache = new Map<string, CacheEntry<unknown>>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T): T {
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
  return data;
}

function stripHtml(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .trim();
}

function extractBackgroundFromImages(images: any): string | null {
  if (!Array.isArray(images)) return null;
  const bgs = images.filter((img) => img && img.type === 'background');
  if (bgs.length === 0) return null;
  bgs.sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0));
  for (const bg of bgs) {
    const url = bg.resolutions?.original?.url || bg.resolutions?.medium?.url;
    if (url) return url;
  }
  return null;
}

const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';
const ANIZIP_BASE = 'https://api.ani.zip';

function normalizeShow(show: Record<string, any>, backdropUrl?: string | null) {
  const image = show.image || {};
  const rating = show.rating?.average ?? null;
  const network = show.network?.name || show.webChannel?.name || null;
  const premiered = String(show.premiered || '');
  const year = premiered.length >= 4 ? premiered.slice(0, 4) : null;
  const embeddedBg = extractBackgroundFromImages(show._embedded?.images);
  const resolvedBg = backdropUrl || embeddedBg;
  const imdbId = typeof show.externals?.imdb === 'string' && /^tt\d+$/.test(show.externals.imdb)
    ? show.externals.imdb
    : null;

  return {
    id: `tvmaze:${show.id}`,
    tvmaze_id: show.id,
    anilist_id: null as number | null,
    tmdb_id: null as string | null,
    imdb_id: imdbId,
    trailer_key: null as string | null,
    subject_id: null as string | null,
    title: show.name || 'Untitled',
    media_type: 'series',
    year,
    rating,
    genres: Array.isArray(show.genres) ? show.genres : [],
    language: show.language || 'English',
    status: show.status || '',
    runtime: show.runtime || show.averageRuntime || null,
    network,
    poster: image.original || image.medium || null,
    poster_medium: image.medium || image.original || null,
    banner: resolvedBg || image.original || image.medium || null,
    summary: stripHtml(show.summary),
    source: 'tvmaze',
  };
}

function normalizeAniListMedia(m: Record<string, any>) {
  const titles = m.title || {};
  const cover = m.coverImage || {};
  const primaryTitle = titles.english || titles.romaji || titles.native || 'Untitled';
  const romaji = titles.romaji || primaryTitle;
  const avgScore = m.averageScore;
  const rating = typeof avgScore === 'number' && avgScore > 0 ? Number((avgScore / 10).toFixed(1)) : null;
  const epThumb = Array.isArray(m.streamingEpisodes)
    ? m.streamingEpisodes.find((ep: any) => ep?.thumbnail)?.thumbnail
    : null;

  return {
    id: `anilist:${m.id}`,
    anilist_id: m.id,
    tvmaze_id: null as number | null,
    subject_id: null as string | null,
    title: primaryTitle,
    romaji_title: romaji,
    media_type: 'anime',
    year: m.seasonYear ? String(m.seasonYear) : null,
    rating,
    genres: Array.isArray(m.genres) ? m.genres.slice(0, 4) : [],
    status: m.status || '',
    runtime: m.duration || null,
    episodes_count: m.episodes || null,
    poster: cover.extraLarge || cover.large || null,
    poster_medium: cover.large || cover.extraLarge || null,
    banner: m.bannerImage || epThumb || cover.extraLarge || null,
    summary: stripHtml(m.description),
    source: 'anilist',
  };
}

function normalizeEpisode(ep: Record<string, any>) {
  const image = ep.image || {};
  return {
    id: ep.id,
    name: ep.name || `Episode ${ep.number ?? ''}`,
    season: ep.season || 1,
    number: ep.number || 1,
    airdate: ep.airdate || null,
    runtime: ep.runtime || null,
    rating: ep.rating?.average ?? null,
    still: image.original || image.medium || null,
    summary: stripHtml(ep.summary),
  };
}

async function fetchShowBackdrop(tvmazeId: number): Promise<string | null> {
  const cacheKey = `tvmaze:bg:${tvmazeId}`;
  const cached = getCached<string>(cacheKey);
  if (cached !== null) return cached || null;
  try {
    const resp = await fetch(`${TVMAZE_BASE}/shows/${tvmazeId}/images`);
    if (!resp.ok) {
      setCached(cacheKey, '');
      return null;
    }
    const bg = extractBackgroundFromImages(await resp.json());
    setCached(cacheKey, bg || '');
    return bg;
  } catch {
    return null;
  }
}

function normalizeCinemetaItem(m: Record<string, any>) {
  const imdbId = String(m.imdb_id || m.id || '').trim();
  const isSeries = m.type === 'series';
  const rawYear = String(m.releaseInfo || m.year || '');
  const yearMatch = rawYear.match(/(19|20)\d{2}/);
  const ratingNum = Number(m.imdbRating);
  const runtimeMatch = String(m.runtime || '').match(/(\d+)/);
  const tmdbRaw = m.moviedb_id ? String(m.moviedb_id) : null;
  const trailerKey = Array.isArray(m.trailers) && m.trailers[0]?.source ? String(m.trailers[0].source) : null;

  return {
    id: `cinemeta:${imdbId}`,
    tvmaze_id: null as number | null,
    anilist_id: null as number | null,
    tmdb_id: tmdbRaw,
    imdb_id: /^tt\d+$/.test(imdbId) ? imdbId : null,
    trailer_key: trailerKey,
    subject_id: null as string | null,
    title: m.name || 'Untitled',
    media_type: isSeries ? 'series' : 'movie',
    year: yearMatch ? yearMatch[0] : null,
    rating: Number.isFinite(ratingNum) && ratingNum > 0 ? Number(ratingNum.toFixed(1)) : null,
    genres: Array.isArray(m.genres) ? m.genres.slice(0, 4) : [],
    runtime: runtimeMatch ? Number(runtimeMatch[1]) : null,
    network: typeof m.country === 'string' ? m.country : null,
    poster: m.poster || null,
    poster_medium: m.poster || null,
    banner: m.background || m.poster || null,
    summary: stripHtml(m.description || ''),
    source: 'cinemeta',
  };
}

async function fetchCinemetaMeta(type: 'movie' | 'series', imdbId: string) {
  if (!/^tt\d{5,12}$/.test(imdbId)) return null;
  const cacheKey = `cinemeta:meta:${type}:${imdbId}`;
  const cached = getCached<any>(cacheKey);
  if (cached !== null) return cached || null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const resp = await fetch(`${CINEMETA_BASE}/meta/${type}/${imdbId}.json`, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) {
      setCached(cacheKey, '');
      return null;
    }
    const json = await resp.json();
    const meta = json?.meta || null;
    setCached(cacheKey, meta || '');
    return meta;
  } catch {
    return null;
  }
}

async function fetchCinemetaPopularMovies() {
  const cached = getCached<any[]>('cinemeta:movies:popular');
  if (cached) return cached;
  try {
    const [topRes, yearRes] = await Promise.allSettled([
      fetch(`${CINEMETA_BASE}/catalog/movie/top.json`).then((r) => (r.ok ? r.json() : null)),
      fetch(`${CINEMETA_BASE}/catalog/movie/year.json`).then((r) => (r.ok ? r.json() : null)),
    ]);
    const raw: any[] = [];
    if (topRes.status === 'fulfilled' && Array.isArray(topRes.value?.metas)) raw.push(...topRes.value.metas);
    if (yearRes.status === 'fulfilled' && Array.isArray(yearRes.value?.metas)) raw.push(...yearRes.value.metas);
    const seen = new Set<string>();
    const list: any[] = [];
    for (const m of raw) {
      const id = String(m?.imdb_id || m?.id || '');
      if (!/^tt\d+$/.test(id) || seen.has(id) || !m.poster) continue;
      seen.add(id);
      list.push(normalizeCinemetaItem({ ...m, type: 'movie' }));
    }
    return setCached('cinemeta:movies:popular', list);
  } catch {
    return [];
  }
}

async function searchCinemetaCatalog(type: 'movie' | 'series', query: string) {
  const q = query.trim();
  if (!q) return [];
  const cacheKey = `cinemeta:search:${type}:${q.toLowerCase()}`;
  const cached = getCached<any[]>(cacheKey);
  if (cached) return cached;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const resp = await fetch(
      `${CINEMETA_BASE}/catalog/${type}/top/search=${encodeURIComponent(q)}.json`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!resp.ok) return [];
    const json = await resp.json();
    const metas = Array.isArray(json?.metas) ? json.metas : [];
    const normalized = metas
      .filter((m: any) => m?.poster && /^tt\d+$/.test(String(m?.imdb_id || m?.id || '')))
      .slice(0, 14)
      .map((m: any) => normalizeCinemetaItem({ ...m, type }));
    return setCached(cacheKey, normalized);
  } catch {
    return [];
  }
}

async function fetchWikidataTmdbId(imdbId: string, mediaType: 'movie' | 'series' | 'anime'): Promise<string | null> {
  if (!/^tt\d{5,12}$/.test(imdbId)) return null;
  const cacheKey = `wd:tmdb:${mediaType}:${imdbId}`;
  const cached = getCached<string>(cacheKey);
  if (cached !== null) return cached || null;
  try {
    const prop = mediaType === 'movie' ? 'P4947' : 'P4983';
    const sparql = `SELECT ?tmdb WHERE { ?item wdt:P345 "${imdbId}"; wdt:${prop} ?tmdb. } LIMIT 1`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const resp = await fetch(
      `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
      {
        signal: controller.signal,
        headers: { 'User-Agent': 'CineGlass/1.0', Accept: 'application/sparql-results+json' },
      }
    );
    clearTimeout(timer);
    if (!resp.ok) {
      setCached(cacheKey, '');
      return null;
    }
    const json = await resp.json();
    const val = json?.results?.bindings?.[0]?.tmdb?.value;
    const tmdb = typeof val === 'string' && /^\d+$/.test(val) ? val : '';
    setCached(cacheKey, tmdb);
    return tmdb || null;
  } catch {
    return null;
  }
}

async function fetchAniZipMapping(anilistId: number) {
  if (!Number.isInteger(anilistId) || anilistId <= 0) return null;
  const cacheKey = `anizip:${anilistId}`;
  const cached = getCached<any>(cacheKey);
  if (cached !== null) return cached || null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const resp = await fetch(`${ANIZIP_BASE}/mappings?anilist_id=${anilistId}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) {
      setCached(cacheKey, '');
      return null;
    }
    const data = await resp.json();
    setCached(cacheKey, data || '');
    return data || null;
  } catch {
    return null;
  }
}

async function resolveExternalIds(opts: {
  mediaType: 'movie' | 'series' | 'anime';
  tvmazeId?: number | null;
  anilistId?: number | null;
  imdbId?: string | null;
  tmdbId?: string | null;
  title?: string | null;
  season?: number | null;
  episode?: number | null;
}): Promise<{
  tmdb_id: string | null;
  imdb_id: string | null;
  trailer_key: string | null;
  embed_season: number | null;
  embed_episode: number | null;
}> {
  let tmdbId = opts.tmdbId && /^\d+$/.test(opts.tmdbId) ? opts.tmdbId : null;
  let imdbId = opts.imdbId && /^tt\d{5,12}$/.test(opts.imdbId) ? opts.imdbId : null;
  let trailerKey: string | null = null;
  let embedSeason = opts.season ?? null;
  let embedEpisode = opts.episode ?? null;

  if (opts.mediaType === 'anime' && opts.anilistId) {
    const az = await fetchAniZipMapping(opts.anilistId);
    const map = az?.mappings || {};
    if (!tmdbId && map.themoviedb_id) tmdbId = String(map.themoviedb_id);
    if (!imdbId && typeof map.imdb_id === 'string' && /^tt\d+$/.test(map.imdb_id)) {
      imdbId = map.imdb_id;
    }
    if (opts.episode && az?.episodes?.[String(opts.episode)]) {
      const epInfo = az.episodes[String(opts.episode)];
      if (Number.isInteger(epInfo.seasonNumber) && epInfo.seasonNumber > 0) {
        embedSeason = epInfo.seasonNumber;
      }
      if (Number.isInteger(epInfo.episodeNumber) && epInfo.episodeNumber > 0) {
        embedEpisode = epInfo.episodeNumber;
      }
    }
  }

  if (!imdbId && opts.mediaType === 'series' && opts.tvmazeId) {
    try {
      const r = await fetch(`${TVMAZE_BASE}/shows/${opts.tvmazeId}`);
      if (r.ok) {
        const show = await r.json();
        if (typeof show?.externals?.imdb === 'string' && /^tt\d+$/.test(show.externals.imdb)) {
          imdbId = show.externals.imdb;
        }
      }
    } catch {
      // Ignore TVmaze fallback error
    }
  }

  if ((!tmdbId || !trailerKey) && imdbId) {
    const cmType = opts.mediaType === 'movie' ? 'movie' : 'series';
    const meta = await fetchCinemetaMeta(cmType, imdbId);
    if (meta) {
      if (!tmdbId && meta.moviedb_id) tmdbId = String(meta.moviedb_id);
      if (!trailerKey && Array.isArray(meta.trailers) && meta.trailers[0]?.source) {
        trailerKey = String(meta.trailers[0].source);
      }
    }
    if (!tmdbId) {
      tmdbId = await fetchWikidataTmdbId(imdbId, opts.mediaType);
    }
  }

  if (!tmdbId && opts.title) {
    const searchType = opts.mediaType === 'movie' ? 'movie' : 'series';
    const hits = await searchCinemetaCatalog(searchType, opts.title);
    const firstImdb = hits[0]?.imdb_id;
    if (firstImdb) {
      imdbId = imdbId || firstImdb;
      const meta = await fetchCinemetaMeta(searchType, firstImdb);
      if (meta?.moviedb_id) tmdbId = String(meta.moviedb_id);
      if (!trailerKey && meta?.trailers?.[0]?.source) trailerKey = String(meta.trailers[0].source);
      if (!tmdbId) tmdbId = await fetchWikidataTmdbId(firstImdb, opts.mediaType);
    }
  }

  return {
    tmdb_id: tmdbId,
    imdb_id: imdbId,
    trailer_key: trailerKey,
    embed_season: embedSeason,
    embed_episode: embedEpisode,
  };
}

async function queryAniList(query: string, variables: Record<string, unknown> = {}) {
  const resp = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (!resp.ok) throw new Error(`AniList HTTP ${resp.status}`);
  const json = await resp.json();
  return json.data || {};
}

const ANILIST_MEDIA_FIELDS = `
      id
      title { romaji english native }
      coverImage { extraLarge large }
      bannerImage
      averageScore
      episodes
      seasonYear
      duration
      genres
      status
      description(asHtml: false)
      streamingEpisodes {
        thumbnail
      }
`;

const ANILIST_CATALOG_QUERY = `
query AnimeCatalog {
  trending: Page(page: 1, perPage: 24) {
    media(type: ANIME, sort: [TRENDING_DESC, POPULARITY_DESC], isAdult: false) {
      ${ANILIST_MEDIA_FIELDS}
    }
  }
  topRated: Page(page: 1, perPage: 24) {
    media(type: ANIME, sort: [SCORE_DESC], isAdult: false) {
      ${ANILIST_MEDIA_FIELDS}
    }
  }
  action: Page(page: 1, perPage: 20) {
    media(type: ANIME, genre_in: ["Action"], sort: [POPULARITY_DESC], isAdult: false) {
      ${ANILIST_MEDIA_FIELDS}
    }
  }
  fantasy: Page(page: 1, perPage: 20) {
    media(type: ANIME, genre_in: ["Fantasy", "Sci-Fi"], sort: [POPULARITY_DESC], isAdult: false) {
      ${ANILIST_MEDIA_FIELDS}
    }
  }
}`;

const ANILIST_SEARCH_QUERY = `
query AnimeSearch($search: String!) {
  Page(page: 1, perPage: 20) {
    media(type: ANIME, search: $search, sort: [POPULARITY_DESC], isAdult: false) {
      ${ANILIST_MEDIA_FIELDS}
    }
  }
}`;

const ANILIST_DETAIL_QUERY = `
query AnimeDetail($id: Int!) {
  Media(id: $id, type: ANIME) {
    id
    title { romaji english native }
    coverImage { extraLarge large }
    bannerImage
    averageScore
    episodes
    seasonYear
    duration
    genres
    status
    description(asHtml: false)
    studios(isMain: true) {
      nodes { name }
    }
    streamingEpisodes {
      title
      thumbnail
    }
    characters(page: 1, perPage: 8, sort: [ROLE, RELEVANCE]) {
      edges {
        role
        node {
          name { full }
          image { medium }
        }
      }
    }
  }
}`;

async function getAnimeCatalogData() {
  const cached = getCached<any>('anime:catalog:v2');
  if (cached) return cached;
  const data = await queryAniList(ANILIST_CATALOG_QUERY);
  const trending = (data.trending?.media || []).map(normalizeAniListMedia);
  const topRated = (data.topRated?.media || []).map(normalizeAniListMedia);
  const action = (data.action?.media || []).map(normalizeAniListMedia);
  const fantasy = (data.fantasy?.media || []).map(normalizeAniListMedia);
  return setCached('anime:catalog:v2', {
    trending,
    top_rated: topRated,
    collections: [
      { id: 'anime-trending', title: 'أنمي رائج الآن', items: trending.slice(0, 20) },
      { id: 'anime-top', title: 'أعلى تقييمات الأنمي', items: topRated.slice(0, 20) },
      { id: 'anime-action', title: 'أنمي أكشن وقتال', items: action.slice(0, 20) },
      { id: 'anime-fantasy', title: 'خيال علمي وفانتازيا', items: fantasy.slice(0, 20) },
    ],
  });
}

async function searchAniListData(q: string) {
  const cached = getCached<any[]>(`anime:search:${q.toLowerCase()}`);
  if (cached) return cached;
  const data = await queryAniList(ANILIST_SEARCH_QUERY, { search: q });
  const list = (data.Page?.media || []).map(normalizeAniListMedia);
  return setCached(`anime:search:${q.toLowerCase()}`, list);
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported URL scheme');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname === 'metadata.google.internal' || hostname.endsWith('.local')) {
    throw new Error('Blocked internal host');
  }
  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    throw new Error('Blocked private IP');
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    for (const rec of records) {
      if (isPrivateIp(rec.address)) {
        throw new Error('Blocked private network address');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Blocked')) {
      throw err;
    }
    throw new Error('Failed to resolve upstream host');
  }
  return parsed;
}

function convertSrtToVtt(rawBytes: ArrayBuffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(rawBytes);
  } catch {
    try {
      text = new TextDecoder('windows-1256').decode(rawBytes);
    } catch {
      text = new TextDecoder('latin1').decode(rawBytes);
    }
  }
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (normalized.toUpperCase().startsWith('WEBVTT')) {
    return normalized + '\n';
  }

  const blocks = normalized.split(/\n{2,}/);
  const cues: string[] = ['WEBVTT', ''];
  const tsRegex = /(\d{1,2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}),(\d{3})/g;

  for (const block of blocks) {
    let lines = block.split('\n').filter((line) => line.trim() != '');
    if (lines.length === 0) continue;
    if (/^\d+$/.test(lines[0].trim()) && lines.length > 1) {
      lines = lines.slice(1);
    }
    lines[0] = lines[0].replace(tsRegex, '$1.$2 --> $3.$4');
    cues.push(lines.join('\n'));
    cues.push('');
  }
  return cues.join('\n');
}

function rewriteM3u8Manifest(
  manifest: string,
  baseUrl: string,
  referer?: string,
  cookie?: string,
  ua?: string
): string {
  const wrap = (target: string) => {
    const absolute = new URL(target, baseUrl).toString();
    const params = new URLSearchParams({ url: absolute });
    if (referer) params.set('referer', referer);
    if (cookie) params.set('cookie', cookie);
    if (ua) params.set('ua', ua);
    return `/api/proxy/stream?${params.toString()}`;
  };

  return (
    manifest
      .split('\n')
      .map((rawLine) => {
        const line = rawLine.trim();
        if (!line) return rawLine;
        if (line.startsWith('#')) {
          return rawLine.replace(/URI="([^"]+)"/g, (_, uri) => `URI="${wrap(uri)}"`);
        }
        return wrap(line);
      })
      .join('\n') + '\n'
  );
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim();
}

async function checkMovieboxHealthy(baseUrl: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1600);
    const resp = await fetch(baseUrl, { signal: controller.signal });
    clearTimeout(timer);
    return resp.status < 500;
  } catch {
    return false;
  }
}

function extractMovieboxImageUrl(val: any): string | null {
  if (typeof val === 'string' && (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('//'))) {
    return val.startsWith('//') ? `https:${val}` : val;
  }
  if (val && typeof val === 'object') {
    for (const key of ['url', 'src', 'original', 'large', 'medium', 'image']) {
      if (typeof val[key] === 'string' && val[key].trim()) {
        const s = val[key].trim();
        return s.startsWith('//') ? `https:${s}` : s;
      }
    }
  }
  return null;
}

function normalizeMovieboxEntry(item: any) {
  const subjectId = String(item?.subject_id || item?.subjectId || item?.id || '').trim();
  if (!subjectId) return null;
  const rawType = String(item.subjectType || item.type || '').toLowerCase();
  const isSeries = ['2', 'tv', 'series', 'show'].includes(rawType);
  const poster =
    extractMovieboxImageUrl(item.poster) ||
    extractMovieboxImageUrl(item.cover) ||
    extractMovieboxImageUrl(item.posterUrl) ||
    extractMovieboxImageUrl(item.poster_url) ||
    extractMovieboxImageUrl(item.image) ||
    extractMovieboxImageUrl(item.thumbnail);
  const banner =
    extractMovieboxImageUrl(item.backdrop) ||
    extractMovieboxImageUrl(item.banner) ||
    extractMovieboxImageUrl(item.stills) ||
    poster;
  const release = String(item.releaseDate || item.year || '');
  const yearMatch = release.match(/(19|20)\d{2}/);
  const ratingNum = Number(item.imdbRatingValue || item.imdb_rating || item.rating || item.score);
  const rawGenre = item.genres || item.genre || item.category;
  const genres = Array.isArray(rawGenre)
    ? rawGenre
    : typeof rawGenre === 'string'
      ? rawGenre.split(/[,/|]+/).map((s: string) => s.trim()).filter(Boolean).slice(0, 5)
      : [];

  return {
    id: `moviebox:${subjectId}`,
    subject_id: subjectId,
    tvmaze_id: null as number | null,
    anilist_id: null as number | null,
    title: item.title || item.name || 'Untitled',
    media_type: isSeries ? 'series' : 'movie',
    year: yearMatch ? yearMatch[0] : release.length >= 4 ? release.slice(0, 4) : null,
    rating: Number.isFinite(ratingNum) && ratingNum > 0 ? Number(ratingNum.toFixed(1)) : null,
    genres,
    network: item.countryName || item.country || null,
    poster,
    poster_medium: poster,
    banner,
    summary: stripHtml(item.description || item.overview || item.synopsis || item.plot || item.intro || ''),
    source: 'moviebox',
  };
}

async function searchMoviebox(baseUrl: string, query: string) {
  for (const pathPart of ['/search', '/api/search']) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(`${baseUrl}${pathPart}?q=${encodeURIComponent(query)}&page=1`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) continue;
      const data = await resp.json();
      const rawItems: any[] = Array.isArray(data)
        ? data
        : data?.results || data?.items || data?.subjectList || data?.data?.items || data?.data?.subjectList || (Array.isArray(data?.data) ? data.data : []);
      const normalized = rawItems.map(normalizeMovieboxEntry).filter(Boolean);
      for (const entry of normalized) {
        if (entry) setCached(`mb:item:${entry.subject_id}`, entry);
      }
      return normalized;
    } catch {
      continue;
    }
  }
  return [];
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', async (_req: Request, res: Response) => {
    const healthy = await checkMovieboxHealthy(DEFAULT_MOVIEBOX_URL);
    res.json({
      status: 'ok',
      service: 'CineGlass',
      moviebox_connected: healthy,
      moviebox_url: DEFAULT_MOVIEBOX_URL,
      runtime: 'preview',
    });
  });

  app.get('/api/tunnel/status', (_req: Request, res: Response) => {
    res.json({
      active: false,
      status: 'idle',
      url: null,
      error: null,
      cloudflared_available: false,
    });
  });

  app.post('/api/tunnel/start', (_req: Request, res: Response) => {
    res.json({
      active: false,
      status: 'error',
      url: null,
      error: 'تعمل ميزة Cloudflare Tunnel عند تشغيل الخادم المحلي (cineglass) على المنفذ 8000.',
      cloudflared_available: false,
    });
  });

  app.post('/api/tunnel/stop', (_req: Request, res: Response) => {
    res.json({
      active: false,
      status: 'idle',
      url: null,
      error: null,
      cloudflared_available: false,
    });
  });

  app.get('/api/movie/:id', async (req: Request, res: Response) => {
    const rawId = String(req.params.id || '').trim();
    const cleanImdb = rawId.replace(/^cinemeta:/, '');

    if (/^tt\d{5,12}$/.test(cleanImdb)) {
      const meta = await fetchCinemetaMeta('movie', cleanImdb);
      if (meta) {
        const baseItem = normalizeCinemetaItem({ ...meta, type: 'movie' });
        const cast = Array.isArray(meta.cast)
          ? meta.cast.slice(0, 12).map((name: string) => ({
              name,
              character: 'Cast',
              photo: null,
            }))
          : [];
        return res.json({
          ...baseItem,
          seasons: [],
          episodes: [],
          cast,
        });
      }
    }

    const subjectId = rawId;
    const base = getCached<any>(`mb:item:${subjectId}`) || {
      id: `moviebox:${subjectId}`,
      subject_id: subjectId,
      tvmaze_id: null,
      anilist_id: null,
      tmdb_id: null,
      imdb_id: null,
      trailer_key: null,
      title: 'Movie',
      media_type: 'movie',
      year: null,
      rating: null,
      genres: [],
      poster: null,
      poster_medium: null,
      banner: null,
      summary: '',
      source: 'moviebox',
    };
    for (const pathPart of ['/detail/', '/api/detail/']) {
      try {
        const r = await fetch(`${DEFAULT_MOVIEBOX_URL}${pathPart}${encodeURIComponent(subjectId)}`);
        if (!r.ok) continue;
        const raw = await r.json();
        const inner = raw?.subject || raw?.data || raw;
        const parsed = normalizeMovieboxEntry({ ...inner, subject_id: subjectId });
        const merged = { ...base, ...(parsed || {}) };
        const ids = await resolveExternalIds({ mediaType: 'movie', title: merged.title });
        return res.json({
          ...merged,
          tmdb_id: merged.tmdb_id || ids.tmdb_id,
          imdb_id: merged.imdb_id || ids.imdb_id,
          trailer_key: merged.trailer_key || ids.trailer_key,
          seasons: [],
          episodes: [],
          cast: [],
        });
      } catch {
        continue;
      }
    }
    res.json({ ...base, seasons: [], episodes: [], cast: [] });
  });

  app.get('/api/movies/popular', async (_req: Request, res: Response) => {
    try {
      const [cmMovies, mbMovies] = await Promise.allSettled([
        fetchCinemetaPopularMovies(),
        checkMovieboxHealthy(DEFAULT_MOVIEBOX_URL).then((ok) =>
          ok ? searchMoviebox(DEFAULT_MOVIEBOX_URL, '2024') : []
        ),
      ]);
      const cmList = cmMovies.status === 'fulfilled' ? cmMovies.value : [];
      const mbList =
        mbMovies.status === 'fulfilled'
          ? mbMovies.value.filter((m: any) => m?.media_type === 'movie')
          : [];
      const merged = [...cmList, ...mbList].slice(0, 48);
      res.json({ results: merged });
    } catch {
      res.json({ results: [] });
    }
  });

  app.get('/api/catalog', async (_req: Request, res: Response) => {
    try {
      const [tvResult, animeResult, cmMovies, bridgeHealthy] = await Promise.all([
        (async () => {
          const cached = getCached<any>('tvmaze:catalog:v2');
          if (cached) return cached;
          const pageResps = await Promise.allSettled([
            fetch(`${TVMAZE_BASE}/shows?page=0`).then((r) => (r.ok ? r.json() : [])),
            fetch(`${TVMAZE_BASE}/shows?page=1`).then((r) => (r.ok ? r.json() : [])),
          ]);
          const rawShows: any[] = [];
          for (const pr of pageResps) {
            if (pr.status === 'fulfilled' && Array.isArray(pr.value)) {
              rawShows.push(...pr.value);
            }
          }
          const seen = new Set<number>();
          const withImages: any[] = [];
          for (const s of rawShows) {
            if (!s || !s.image?.original || seen.has(s.id)) continue;
            seen.add(s.id);
            withImages.push(normalizeShow(s));
          }
          withImages.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));

          await Promise.allSettled(
            withImages.slice(0, 24).map(async (item) => {
              if (!item.tvmaze_id) return;
              const bg = await fetchShowBackdrop(item.tvmaze_id);
              if (bg) item.banner = bg;
            })
          );

          const featured = withImages[0] ?? null;
          const trending = withImages.slice(0, 36);
          const scifi = withImages
            .filter((s) => s.genres.includes('Science-Fiction') || s.genres.includes('Thriller'))
            .slice(0, 20);
          const drama = withImages.filter((s) => s.genres.includes('Drama')).slice(0, 20);
          const crime = withImages
            .filter((s) => s.genres.includes('Crime') || s.genres.includes('Mystery'))
            .slice(0, 20);
          const action = withImages
            .filter((s) => s.genres.includes('Action') || s.genres.includes('Adventure'))
            .slice(0, 20);
          const comedy = withImages.filter((s) => s.genres.includes('Comedy')).slice(0, 20);

          return setCached('tvmaze:catalog:v2', {
            featured,
            trending,
            collections: [
              { id: 'trending', title: 'الأعلى تقييماً', items: trending.slice(0, 20) },
              { id: 'scifi', title: 'خيال علمي وإثارة', items: scifi },
              { id: 'drama', title: 'دراما مختارة', items: drama },
              { id: 'crime', title: 'جريمة وغموض', items: crime },
              { id: 'action', title: 'أكشن ومغامرة', items: action },
              { id: 'comedy', title: 'كوميديا', items: comedy },
            ],
          });
        })(),
        getAnimeCatalogData().catch(() => ({ trending: [], collections: [] })),
        fetchCinemetaPopularMovies().catch(() => []),
        checkMovieboxHealthy(DEFAULT_MOVIEBOX_URL),
      ]);

      const heroItems: any[] = [];
      const tvTrending = tvResult.trending || [];
      const animeTrending = animeResult.trending || [];
      for (let i = 0; i < 4; i++) {
        if (i < tvTrending.length) heroItems.push(tvTrending[i]);
        if (i < animeTrending.length) heroItems.push(animeTrending[i]);
      }

      const collections = [...(tvResult.collections || [])];
      if (Array.isArray(cmMovies) && cmMovies.length > 0) {
        collections.splice(1, 0, {
          id: 'cinemeta-movies',
          title: 'أفلام عالمية جاهزة للبث',
          items: cmMovies.slice(0, 20),
        });
      }
      if (animeResult.collections?.[0]) {
        collections.splice(Math.min(2, collections.length), 0, animeResult.collections[0]);
      }
      if (animeResult.collections?.[1]) {
        collections.splice(Math.min(4, collections.length), 0, animeResult.collections[1]);
      }

      res.json({
        featured: tvResult.featured,
        hero_items: heroItems.slice(0, 6),
        trending: tvTrending,
        collections,
        bridge_connected: bridgeHealthy,
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Catalog error' });
    }
  });

  app.get('/api/anime/catalog', async (_req: Request, res: Response) => {
    try {
      res.json(await getAnimeCatalogData());
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'AniList error' });
    }
  });

  app.get('/api/anime/search', async (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ query: '', results: [] });
    try {
      res.json({ query: q, results: await searchAniListData(q) });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'AniList search error' });
    }
  });

  app.get('/api/anime/resolve', async (req: Request, res: Response) => {
    const anilistId = req.query.anilist_id ? Number(req.query.anilist_id) : null;
    const episodeNum = req.query.episode ? Number(req.query.episode) : 1;
    const title = req.query.title ? String(req.query.title) : null;
    const ids = await resolveExternalIds({
      mediaType: 'anime',
      anilistId,
      title,
      episode: episodeNum,
    });

    res.json({
      ready: false,
      bridge_connected: false,
      reason: 'anicli_not_installed',
      tmdb_id: ids.tmdb_id,
      imdb_id: ids.imdb_id,
      trailer_key: ids.trailer_key,
      embed_season: ids.embed_season ?? 1,
      embed_episode: ids.embed_episode ?? episodeNum,
      streams: [],
      captions: [],
    });
  });

  app.get('/api/anime/:id', async (req: Request, res: Response) => {
    const anilistId = Number(req.params.id);
    if (!Number.isInteger(anilistId) || anilistId <= 0) {
      return res.status(400).json({ error: 'Invalid AniList ID' });
    }
    const cached = getCached<any>(`anime:detail:v2:${anilistId}`);
    if (cached) return res.json(cached);

    try {
      const [data, az] = await Promise.all([
        queryAniList(ANILIST_DETAIL_QUERY, { id: anilistId }),
        fetchAniZipMapping(anilistId),
      ]);
      const raw = data.Media;
      if (!raw) return res.status(404).json({ error: 'Anime not found' });

      const normalized: any = normalizeAniListMedia(raw);
      const studio = raw.studios?.nodes?.[0]?.name;
      if (studio) normalized.network = studio;

      const azMap = az?.mappings || {};
      const azEpisodes = az?.episodes || {};
      normalized.tmdb_id = azMap.themoviedb_id ? String(azMap.themoviedb_id) : null;
      normalized.imdb_id =
        typeof azMap.imdb_id === 'string' && /^tt\d+$/.test(azMap.imdb_id) ? azMap.imdb_id : null;

      const streamingEps: any[] = raw.streamingEpisodes || [];
      const azCount = Object.keys(azEpisodes).filter((k) => /^\d+$/.test(k)).length;
      const totalEps = Math.min(Math.max(Number(raw.episodes || 0), streamingEps.length, azCount, 12), 200);
      const episodes = Array.from({ length: totalEps }, (_, idx) => {
        const epNum = idx + 1;
        const metaEp = streamingEps[idx] || {};
        const azEp = azEpisodes[String(epNum)] || {};
        const azTitle = azEp.title?.en || azEp.title?.['x-jat'] || null;
        return {
          id: anilistId * 10000 + epNum,
          name: metaEp.title || azTitle || `الحلقة ${epNum}`,
          season: 1,
          number: epNum,
          embed_season: Number.isInteger(azEp.seasonNumber) && azEp.seasonNumber > 0 ? azEp.seasonNumber : 1,
          embed_episode: Number.isInteger(azEp.episodeNumber) && azEp.episodeNumber > 0 ? azEp.episodeNumber : epNum,
          airdate: azEp.airDate || null,
          runtime: azEp.runtime || normalized.runtime,
          rating: azEp.rating ? Number(azEp.rating) : null,
          still: azEp.image || metaEp.thumbnail || normalized.banner || normalized.poster,
          summary: stripHtml(azEp.overview || azEp.summary || ''),
        };
      });

      const cast = (raw.characters?.edges || []).map((edge: any) => ({
        name: edge.node?.name?.full || '',
        character: edge.role || 'Character',
        photo: edge.node?.image?.medium || null,
      }));

      const payload = setCached(`anime:detail:v2:${anilistId}`, {
        ...normalized,
        seasons: [{ id: 1, number: 1, name: 'Season 1', episodeOrder: episodes.length }],
        episodes,
        cast,
      });
      res.json(payload);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'AniList detail error' });
    }
  });

  app.get('/api/search', async (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ query: '', results: [] });

    const cached = getCached<any[]>(`search:v2:${q.toLowerCase()}`);
    if (cached) {
      return res.json({ query: q, results: cached });
    }

    const [tvmazeRes, animeRes, cmMovieRes, movieboxRes] = await Promise.allSettled([
      fetch(`${TVMAZE_BASE}/search/shows?q=${encodeURIComponent(q)}`).then((r) => (r.ok ? r.json() : [])),
      searchAniListData(q),
      searchCinemetaCatalog('movie', q),
      checkMovieboxHealthy(DEFAULT_MOVIEBOX_URL).then((ok) =>
        ok ? searchMoviebox(DEFAULT_MOVIEBOX_URL, q) : []
      ),
    ]);

    const tvmazeList: any[] =
      tvmazeRes.status === 'fulfilled' && Array.isArray(tvmazeRes.value)
        ? tvmazeRes.value.slice(0, 12).map((entry: any) => normalizeShow(entry.show)).filter((x: any) => x)
        : [];
    const animeList: any[] = animeRes.status === 'fulfilled' ? animeRes.value : [];
    const cmMovieList: any[] = cmMovieRes.status === 'fulfilled' ? cmMovieRes.value : [];
    const mbList: any[] = movieboxRes.status === 'fulfilled' ? movieboxRes.value : [];

    const byTitle = new Map<string, any>();
    for (const s of tvmazeList) {
      byTitle.set(s.title.toLowerCase(), s);
    }

    const movies: any[] = [...cmMovieList];
    const extraSeries: any[] = [];

    for (const mb of mbList) {
      if (!mb) continue;
      const key = String(mb.title || '').toLowerCase();
      if (mb.media_type === 'series' && byTitle.has(key)) {
        byTitle.get(key).subject_id = mb.subject_id;
      } else if (mb.media_type === 'movie') {
        movies.push(mb);
      } else {
        extraSeries.push(mb);
      }
    }

    const combined = [
      ...tvmazeList.slice(0, 8),
      ...animeList.slice(0, 8),
      ...movies.slice(0, 10),
      ...tvmazeList.slice(8),
      ...extraSeries,
    ].slice(0, 36);
    setCached(`search:v2:${q.toLowerCase()}`, combined);
    res.json({ query: q, results: combined });
  });

  app.get('/api/show/:id', async (req: Request, res: Response) => {
    const showId = Number(req.params.id);
    if (!Number.isInteger(showId) || showId <= 0) {
      return res.status(400).json({ error: 'Invalid show ID' });
    }

    const cached = getCached<Record<string, unknown>>(`show:v2:${showId}`);
    if (cached) return res.json(cached);

    try {
      const resp = await fetch(
        `${TVMAZE_BASE}/shows/${showId}?embed[]=seasons&embed[]=episodes&embed[]=cast&embed[]=images`
      );
      if (!resp.ok) return res.status(404).json({ error: 'Show not found' });
      const raw = await resp.json();
      const normalized = normalizeShow(raw);
      const embedded = raw._embedded || {};

      const ids = await resolveExternalIds({
        mediaType: 'series',
        tvmazeId: showId,
        imdbId: normalized.imdb_id,
        title: normalized.title,
      });

      const seasons = (embedded.seasons || []).map((s: any) => ({
        id: s.id,
        number: s.number || 1,
        name: s.name || `Season ${s.number || 1}`,
        episodeOrder: s.episodeOrder || null,
        premiereDate: s.premiereDate || null,
        poster: s.image?.original || normalized.poster,
        summary: stripHtml(s.summary),
      }));

      const episodes = (embedded.episodes || [])
        .filter((ep: any) => (ep.season ?? 0) > 0)
        .map(normalizeEpisode);

      const cast = (embedded.cast || []).slice(0, 12).map((c: any) => ({
        name: c.person?.name || '',
        character: c.character?.name || '',
        photo: c.person?.image?.medium || null,
      }));

      const payload = setCached(`show:v2:${showId}`, {
        ...normalized,
        tmdb_id: ids.tmdb_id,
        imdb_id: ids.imdb_id || normalized.imdb_id,
        trailer_key: ids.trailer_key,
        seasons,
        episodes,
        cast,
      });
      res.json(payload);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Show details error' });
    }
  });

  app.get('/api/resolve', async (req: Request, res: Response) => {
    const title = String(req.query.title || '').trim();
    const rawMediaType = String(req.query.media_type || 'series');
    const mediaType: 'movie' | 'series' | 'anime' =
      rawMediaType === 'movie' ? 'movie' : rawMediaType === 'anime' ? 'anime' : 'series';
    const year = req.query.year ? String(req.query.year) : null;
    const subjectIdParam = req.query.subject_id ? String(req.query.subject_id) : null;
    const tvmazeId = req.query.tvmaze_id ? Number(req.query.tvmaze_id) : null;
    const imdbId = req.query.imdb_id ? String(req.query.imdb_id) : null;
    const tmdbIdParam = req.query.tmdb_id ? String(req.query.tmdb_id) : null;
    const season = req.query.season ? Number(req.query.season) : null;
    const episode = req.query.episode ? Number(req.query.episode) : null;

    if (!title) {
      return res.status(400).json({ error: 'Title is required' });
    }

    const [ids, healthy] = await Promise.all([
      resolveExternalIds({
        mediaType,
        tvmazeId,
        imdbId,
        tmdbId: tmdbIdParam,
        title,
        season,
        episode,
      }),
      checkMovieboxHealthy(DEFAULT_MOVIEBOX_URL),
    ]);

    if (!healthy) {
      return res.json({
        ready: false,
        bridge_connected: false,
        reason: 'moviebox_offline',
        moviebox_url: DEFAULT_MOVIEBOX_URL,
        subject_id: subjectIdParam,
        tmdb_id: ids.tmdb_id,
        imdb_id: ids.imdb_id,
        trailer_key: ids.trailer_key,
        embed_season: ids.embed_season,
        embed_episode: ids.embed_episode,
        streams: [],
        captions: [],
      });
    }

    let resolvedSubjectId = subjectIdParam;
    if (!resolvedSubjectId) {
      const candidates = await searchMoviebox(DEFAULT_MOVIEBOX_URL, title);
      if (candidates.length === 0) {
        return res.json({
          ready: false,
          bridge_connected: true,
          reason: 'not_found_on_moviebox',
          moviebox_url: DEFAULT_MOVIEBOX_URL,
          subject_id: null,
          tmdb_id: ids.tmdb_id,
          imdb_id: ids.imdb_id,
          trailer_key: ids.trailer_key,
          embed_season: ids.embed_season,
          embed_episode: ids.embed_episode,
          streams: [],
          captions: [],
        });
      }
      const target = normalizeTitle(title);
      candidates.sort((a: any, b: any) => {
        const scoreItem = (item: any) => {
          let score = 0;
          const ct = normalizeTitle(item.title || '');
          if (ct === target) score += 10;
          else if (ct.includes(target) || target.includes(ct)) score += 5;
          if (year && item.year === year) score += 4;
          if (item.media_type === mediaType) score += 2;
          return score;
        };
        return scoreItem(b) - scoreItem(a);
      });
      resolvedSubjectId = candidates[0]?.subject_id ?? null;
    }

    if (!resolvedSubjectId) {
      return res.json({
        ready: false,
        bridge_connected: true,
        reason: 'not_found_on_moviebox',
        moviebox_url: DEFAULT_MOVIEBOX_URL,
        subject_id: null,
        tmdb_id: ids.tmdb_id,
        imdb_id: ids.imdb_id,
        trailer_key: ids.trailer_key,
        embed_season: ids.embed_season,
        embed_episode: ids.embed_episode,
        streams: [],
        captions: [],
      });
    }

    const qs = mediaType === 'series' && season && episode ? `?se=${season}&ep=${episode}` : '';

    const [streamRes, captionsRes] = await Promise.allSettled([
      fetch(`${DEFAULT_MOVIEBOX_URL}/api/stream/${encodeURIComponent(resolvedSubjectId)}${qs}`).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch(`${DEFAULT_MOVIEBOX_URL}/api/stream/${encodeURIComponent(resolvedSubjectId)}/captions${qs}`).then((r) =>
        r.ok ? r.json() : null
      ),
    ]);

    const streams: any[] = [];
    if (streamRes.status === 'fulfilled' && streamRes.value) {
      const payload = streamRes.value;
      const rawList = Array.isArray(payload)
        ? payload
        : payload.streams || payload.sources || payload.downloads || payload.data || (payload.url ? [payload] : []);
      const defaultHeaders = !Array.isArray(payload) && payload.headers ? payload.headers : {};

      for (const entry of rawList) {
        const url = entry?.url || entry?.src || entry?.stream_url;
        if (!url) continue;
        const headers = entry.headers || defaultHeaders || {};
        const params = new URLSearchParams({ url });
        if (headers.Referer) params.set('referer', headers.Referer);
        if (headers.Cookie) params.set('cookie', headers.Cookie);

        const quality = String(entry.resolution || entry.quality || entry.label || 'Auto');
        const fmt = String(entry.format || entry.type || '').toLowerCase();
        const isHls = url.toLowerCase().includes('.m3u8') || fmt.includes('hls') || fmt.includes('mpegurl');

        streams.push({
          quality,
          format: isHls ? 'hls' : 'mp4',
          raw_url: url,
          proxy_url: `/api/proxy/stream?${params.toString()}`,
          size: entry.size || null,
        });
      }
    }

    const captions: any[] = [];
    if (captionsRes.status === 'fulfilled' && captionsRes.value) {
      const payload = captionsRes.value;
      const rawList = Array.isArray(payload)
        ? payload
        : payload.captions || payload.subtitles || payload.data || [];

      for (const entry of rawList) {
        const url = entry?.url || entry?.src;
        if (!url) continue;
        const lang = String(entry.lan || entry.lang || entry.srclang || 'en');
        const label = String(entry.lanName || entry.label || entry.language || lang.toUpperCase());
        captions.push({
          lang,
          label,
          raw_url: url,
          proxy_url: `/api/proxy/subtitle?${new URLSearchParams({ url }).toString()}`,
          default: lang.toLowerCase().startsWith('ar'),
        });
      }
    }

    res.json({
      ready: streams.length > 0,
      bridge_connected: true,
      reason: streams.length > 0 ? 'ok' : 'no_streams_returned',
      moviebox_url: DEFAULT_MOVIEBOX_URL,
      subject_id: resolvedSubjectId,
      tmdb_id: ids.tmdb_id,
      imdb_id: ids.imdb_id,
      trailer_key: ids.trailer_key,
      embed_season: ids.embed_season,
      embed_episode: ids.embed_episode,
      streams,
      captions,
    });
  });

  app.get('/api/proxy/subtitle', async (req: Request, res: Response) => {
    const rawUrl = String(req.query.url || '');
    if (!rawUrl) return res.status(400).json({ error: 'Missing url parameter' });

    try {
      const safeUrl = await validateExternalUrl(rawUrl);
      const upstream = await fetch(safeUrl.toString(), {
        headers: { 'User-Agent': 'CineGlass/1.0' },
      });
      if (!upstream.ok) {
        return res.status(502).json({ error: `Upstream subtitle returned ${upstream.status}` });
      }
      const bytes = await upstream.arrayBuffer();
      const vtt = convertSrtToVtt(bytes);
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(vtt);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Subtitle proxy failed' });
    }
  });

  app.get('/api/proxy/stream', async (req: Request, res: Response) => {
    const rawUrl = String(req.query.url || '');
    const referer = req.query.referer ? String(req.query.referer) : undefined;
    const cookie = req.query.cookie ? String(req.query.cookie) : undefined;
    const ua = req.query.ua ? String(req.query.ua) : undefined;
    if (!rawUrl) return res.status(400).json({ error: 'Missing url parameter' });

    try {
      const safeUrl = await validateExternalUrl(rawUrl);
      const headers: Record<string, string> = {
        'User-Agent': ua || 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36',
      };
      if (referer) headers.Referer = referer;
      if (cookie) headers.Cookie = cookie;
      if (req.headers.range) headers.Range = req.headers.range;

      const upstream = await fetch(safeUrl.toString(), { headers });
      const contentType = (upstream.headers.get('content-type') || 'application/octet-stream').toLowerCase();
      const isHls = safeUrl.pathname.toLowerCase().includes('.m3u8') || contentType.includes('mpegurl');

      res.setHeader('Access-Control-Allow-Origin', '*');

      if (isHls) {
        const text = await upstream.text();
        const rewritten = rewriteM3u8Manifest(text, upstream.url || safeUrl.toString(), referer, cookie, ua);
        res.status(upstream.status);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        return res.send(rewritten);
      }

      res.status(upstream.status);
      res.setHeader('Accept-Ranges', 'bytes');
      const ct = upstream.headers.get('content-type');
      const cl = upstream.headers.get('content-length');
      const cr = upstream.headers.get('content-range');
      if (ct) res.setHeader('Content-Type', ct);
      if (cl) res.setHeader('Content-Length', cl);
      if (cr) res.setHeader('Content-Range', cr);

      if (!upstream.body) {
        return res.end();
      }
      const nodeStream = Readable.fromWeb(upstream.body as any);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      nodeStream.pipe(res);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Stream proxy failed' });
    }
  });

  const docsDir = path.resolve(__dirname, 'docs');
  const demoDir = path.resolve(__dirname, 'docs/demo');
  app.use('/demo', express.static(demoDir));
  app.use('/promo', express.static(docsDir));

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CineGlass preview running at http://127.0.0.1:${PORT}`);
  });
}

startServer();
