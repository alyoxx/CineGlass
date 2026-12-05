export type MediaType = 'series' | 'movie' | 'anime';

export interface MediaItem {
  id: string;
  tvmaze_id: number | null;
  anilist_id?: number | null;
  subject_id: string | null;
  title: string;
  romaji_title?: string;
  media_type: MediaType;
  year: string | null;
  rating: number | null;
  genres: string[];
  language?: string;
  status?: string;
  runtime?: number | null;
  episodes_count?: number | null;
  network?: string | null;
  poster: string | null;
  poster_medium?: string | null;
  banner?: string | null;
  summary: string;
  source: 'tvmaze' | 'moviebox' | 'anilist';
}

export interface Season {
  id: number;
  number: number;
  name: string;
  episodeOrder: number | null;
  premiereDate?: string | null;
  poster?: string | null;
  summary?: string;
}

export interface Episode {
  id: number;
  name: string;
  season: number;
  number: number;
  airdate: string | null;
  runtime: number | null;
  rating: number | null;
  still: string | null;
  summary: string;
}

export interface CastMember {
  name: string;
  character: string;
  photo: string | null;
}

export interface ShowDetails extends MediaItem {
  seasons: Season[];
  episodes: Episode[];
  cast: CastMember[];
}

export interface ResolvedStream {
  quality: string;
  format: 'hls' | 'mp4';
  raw_url: string;
  proxy_url: string;
  size?: string | number | null;
}

export interface ResolvedCaption {
  lang: string;
  label: string;
  raw_url: string;
  proxy_url: string;
  default?: boolean;
}

export interface ResolveResponse {
  ready: boolean;
  bridge_connected: boolean;
  reason: string;
  moviebox_url?: string;
  subject_id?: string | null;
  streams: ResolvedStream[];
  captions: ResolvedCaption[];
}

export interface CatalogCollection {
  id: string;
  title: string;
  items: MediaItem[];
}

export interface CatalogResponse {
  featured: MediaItem | null;
  hero_items?: MediaItem[];
  trending: MediaItem[];
  collections: CatalogCollection[];
  bridge_connected: boolean;
}
