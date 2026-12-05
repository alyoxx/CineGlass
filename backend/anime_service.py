"""AniList GraphQL API (keyless) + async anicli-api stream extractor service."""

from __future__ import annotations

import asyncio
import importlib
import re
from typing import Any, Optional
from urllib.parse import urlencode

from backend.cache import TTLCache
from backend.http_pool import get_http_client
from backend.metadata_service import strip_html

ANILIST_URL = "https://graphql.anilist.co"

_MEDIA_FIELDS = """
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
"""

_CATALOG_QUERY = f"""
query AnimeCatalog {{
  trending: Page(page: 1, perPage: 24) {{
    media(type: ANIME, sort: [TRENDING_DESC, POPULARITY_DESC], isAdult: false) {{
      {_MEDIA_FIELDS}
    }}
  }}
  topRated: Page(page: 1, perPage: 24) {{
    media(type: ANIME, sort: [SCORE_DESC], isAdult: false) {{
      {_MEDIA_FIELDS}
    }}
  }}
  action: Page(page: 1, perPage: 20) {{
    media(type: ANIME, genre_in: ["Action"], sort: [POPULARITY_DESC], isAdult: false) {{
      {_MEDIA_FIELDS}
    }}
  }}
  fantasy: Page(page: 1, perPage: 20) {{
    media(type: ANIME, genre_in: ["Fantasy", "Sci-Fi"], sort: [POPULARITY_DESC], isAdult: false) {{
      {_MEDIA_FIELDS}
    }}
  }}
}}
"""

_SEARCH_QUERY = f"""
query AnimeSearch($search: String!) {{
  Page(page: 1, perPage: 20) {{
    media(type: ANIME, search: $search, sort: [POPULARITY_DESC], isAdult: false) {{
      {_MEDIA_FIELDS}
    }}
  }}
}}
"""

_DETAIL_QUERY = """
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
}
"""

_EXTRACTOR_MODULES = (
    "anicli_api.source.animego",
    "anicli_api.source.anilibria",
    "anicli_api.source.animevost",
    "anicli_api.source.jutsu",
)


def _norm(text: str) -> str:
    return re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", text.lower()).strip()


def _token_score(candidate: str, targets: list[str]) -> int:
    cand_norm = _norm(candidate)
    if not cand_norm:
        return 0
    cand_tokens = set(cand_norm.split())
    best = 0
    for target in targets:
        t_norm = _norm(target)
        if not t_norm:
            continue
        if cand_norm == t_norm:
            return 100
        if t_norm in cand_norm or cand_norm in t_norm:
            best = max(best, 70)
        t_tokens = set(t_norm.split())
        if cand_tokens and t_tokens:
            overlap = len(cand_tokens & t_tokens)
            score = int((overlap / max(len(cand_tokens), len(t_tokens))) * 60)
            best = max(best, score)
    return best


def _normalize_anilist_media(m: dict[str, Any]) -> dict[str, Any]:
    titles = m.get("title") or {}
    cover = m.get("coverImage") or {}
    primary_title = titles.get("english") or titles.get("romaji") or titles.get("native") or "Untitled"
    romaji = titles.get("romaji") or primary_title
    avg_score = m.get("averageScore")
    rating = round(avg_score / 10.0, 1) if isinstance(avg_score, (int, float)) and avg_score > 0 else None

    streaming_eps = m.get("streamingEpisodes") or []
    ep_thumb = next(
        (ep.get("thumbnail") for ep in streaming_eps if isinstance(ep, dict) and ep.get("thumbnail")),
        None,
    )
    backdrop = m.get("bannerImage") or ep_thumb or cover.get("extraLarge")

    return {
        "id": f"anilist:{m.get('id')}",
        "anilist_id": m.get("id"),
        "tvmaze_id": None,
        "subject_id": None,
        "title": primary_title,
        "romaji_title": romaji,
        "media_type": "anime",
        "year": str(m["seasonYear"]) if m.get("seasonYear") else None,
        "rating": rating,
        "genres": (m.get("genres") or [])[:4],
        "status": m.get("status") or "",
        "runtime": m.get("duration"),
        "episodes_count": m.get("episodes"),
        "poster": cover.get("extraLarge") or cover.get("large"),
        "poster_medium": cover.get("large") or cover.get("extraLarge"),
        "banner": backdrop,
        "summary": strip_html(m.get("description")),
        "source": "anilist",
    }


def _build_proxy_stream_url(raw_url: str, headers: Optional[dict[str, str]] = None) -> str:
    params: dict[str, str] = {"url": raw_url}
    if headers:
        for key, val in headers.items():
            lower = key.lower()
            if lower == "referer" and val:
                params["referer"] = val
            elif lower == "user-agent" and val:
                params["ua"] = val
            elif lower == "cookie" and val:
                params["cookie"] = val
    return f"/api/proxy/stream?{urlencode(params)}"


class AnimeService:
    """AniList GraphQL metadata + async anicli-api stream extraction with TTL cache."""

    def __init__(self) -> None:
        self._meta_cache = TTLCache(max_entries=512, default_ttl=900)
        self._stream_cache = TTLCache(max_entries=320, default_ttl=300)

    async def _gql(self, query: str, variables: Optional[dict[str, Any]] = None) -> dict[str, Any]:
        client = get_http_client()
        resp = await client.post(
            ANILIST_URL,
            json={"query": query, "variables": variables or {}},
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        resp.raise_for_status()
        payload = resp.json()
        return payload.get("data") or {}

    async def get_catalog(self) -> dict[str, Any]:
        cached = self._meta_cache.get("anime:catalog:v2")
        if cached is not None:
            return cached

        data = await self._gql(_CATALOG_QUERY)
        trending = [_normalize_anilist_media(m) for m in ((data.get("trending") or {}).get("media") or [])]
        top_rated = [_normalize_anilist_media(m) for m in ((data.get("topRated") or {}).get("media") or [])]
        action = [_normalize_anilist_media(m) for m in ((data.get("action") or {}).get("media") or [])]
        fantasy = [_normalize_anilist_media(m) for m in ((data.get("fantasy") or {}).get("media") or [])]

        result = {
            "trending": trending,
            "top_rated": top_rated,
            "collections": [
                {"id": "anime-trending", "title": "أنمي رائج الآن", "items": trending[:20]},
                {"id": "anime-top", "title": "أعلى تقييمات الأنمي", "items": top_rated[:20]},
                {"id": "anime-action", "title": "أنمي أكشن وقتال", "items": action[:20]},
                {"id": "anime-fantasy", "title": "خيال علمي وفانتازيا", "items": fantasy[:20]},
            ],
        }
        return self._meta_cache.set("anime:catalog:v2", result)

    async def search(self, query: str) -> list[dict[str, Any]]:
        clean = query.strip()
        if not clean:
            return []
        cache_key = f"anime:search:{clean.lower()}"
        cached = self._meta_cache.get(cache_key)
        if cached is not None:
            return cached

        data = await self._gql(_SEARCH_QUERY, {"search": clean})
        raw_list = ((data.get("Page") or {}).get("media")) or []
        results = [_normalize_anilist_media(m) for m in raw_list]
        return self._meta_cache.set(cache_key, results)

    async def get_details(self, anilist_id: int) -> dict[str, Any]:
        cache_key = f"anime:detail:{anilist_id}"
        cached = self._meta_cache.get(cache_key)
        if cached is not None:
            return cached

        data = await self._gql(_DETAIL_QUERY, {"id": anilist_id})
        raw = data.get("Media")
        if not raw:
            raise ValueError("Anime not found")

        normalized = _normalize_anilist_media(raw)
        studios = [n.get("name") for n in ((raw.get("studios") or {}).get("nodes") or []) if n.get("name")]
        if studios:
            normalized["network"] = studios[0]

        streaming_eps = raw.get("streamingEpisodes") or []
        total_eps = raw.get("episodes") or len(streaming_eps) or 12
        total_eps = min(int(total_eps), 200)

        episodes: list[dict[str, Any]] = []
        for idx in range(1, total_eps + 1):
            meta_ep = streaming_eps[idx - 1] if idx - 1 < len(streaming_eps) else {}
            ep_title = meta_ep.get("title") or f"الحلقة {idx}"
            episodes.append(
                {
                    "id": anilist_id * 10000 + idx,
                    "name": ep_title,
                    "season": 1,
                    "number": idx,
                    "airdate": None,
                    "runtime": normalized.get("runtime"),
                    "rating": None,
                    "still": meta_ep.get("thumbnail") or normalized.get("banner") or normalized.get("poster"),
                    "summary": "",
                }
            )

        cast: list[dict[str, Any]] = []
        for edge in ((raw.get("characters") or {}).get("edges") or []):
            node = edge.get("node") or {}
            cast.append(
                {
                    "name": (node.get("name") or {}).get("full") or "",
                    "character": edge.get("role") or "Character",
                    "photo": (node.get("image") or {}).get("medium"),
                }
            )

        payload = {
            **normalized,
            "seasons": [{"id": 1, "number": 1, "name": "Season 1", "episodeOrder": len(episodes)}],
            "episodes": episodes,
            "cast": cast,
        }
        return self._meta_cache.set(cache_key, payload)

    async def _resolve_via_extractor(
        self,
        module_name: str,
        queries: list[str],
        episode_number: int,
    ) -> list[dict[str, Any]]:
        try:
            mod = importlib.import_module(module_name)
            extractor_cls = getattr(mod, "Extractor", None)
            if extractor_cls is None:
                return []
            extractor = extractor_cls()
        except Exception:
            return []

        search_results = []
        for q in queries:
            if not q:
                continue
            try:
                search_results = await asyncio.wait_for(extractor.a_search(q), timeout=8.0)
                if search_results:
                    break
            except Exception:
                continue

        if not search_results:
            return []

        ranked = sorted(
            search_results,
            key=lambda item: _token_score(str(getattr(item, "title", "")), queries),
            reverse=True,
        )
        best_match = ranked[0]
        if _token_score(str(getattr(best_match, "title", "")), queries) < 25:
            return []

        anime_obj = await asyncio.wait_for(best_match.a_get_anime(), timeout=8.0)
        episodes = await asyncio.wait_for(anime_obj.a_get_episodes(), timeout=8.0)
        if not episodes:
            return []

        ep_idx = max(0, min(episode_number - 1, len(episodes) - 1))
        target_ep = episodes[ep_idx]
        sources = await asyncio.wait_for(target_ep.a_get_sources(), timeout=8.0)
        if not sources:
            return []

        video_tasks = [
            asyncio.wait_for(src.a_get_videos(), timeout=8.0) for src in sources[:3]
        ]
        video_batches = await asyncio.gather(*video_tasks, return_exceptions=True)

        resolved_streams: list[dict[str, Any]] = []
        seen_urls: set[str] = set()

        for batch in video_batches:
            if not isinstance(batch, list):
                continue
            for video in batch:
                raw_url = getattr(video, "url", None)
                if not raw_url or raw_url in seen_urls:
                    continue
                seen_urls.add(raw_url)
                headers = getattr(video, "headers", None) or {}
                if not isinstance(headers, dict):
                    headers = {}
                quality_val = getattr(video, "quality", None)
                quality = f"{quality_val}p" if isinstance(quality_val, int) else str(quality_val or "Auto")
                vtype = str(getattr(video, "type", "") or "").lower()
                is_hls = ".m3u8" in raw_url.lower() or "m3u8" in vtype or "hls" in vtype

                resolved_streams.append(
                    {
                        "quality": quality,
                        "format": "hls" if is_hls else "mp4",
                        "raw_url": raw_url,
                        "proxy_url": _build_proxy_stream_url(raw_url, headers),
                        "size": None,
                    }
                )

        return resolved_streams

    async def resolve_episode(
        self,
        title: str,
        romaji_title: Optional[str] = None,
        episode: int = 1,
    ) -> dict[str, Any]:
        queries = [q for q in dict.fromkeys([title.strip(), (romaji_title or "").strip()]) if q]
        cache_key = f"anime:stream:{'|'.join(queries).lower()}:ep{episode}"
        cached = self._stream_cache.get(cache_key)
        if cached is not None:
            return cached

        try:
            importlib.import_module("anicli_api")
            anicli_available = True
        except ImportError:
            anicli_available = False

        if not anicli_available:
            return {
                "ready": False,
                "bridge_connected": False,
                "reason": "anicli_not_installed",
                "streams": [],
                "captions": [],
            }

        tasks = [
            self._resolve_via_extractor(mod, queries, episode)
            for mod in _EXTRACTOR_MODULES
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        all_streams: list[dict[str, Any]] = []
        for res in results:
            if isinstance(res, list) and res:
                all_streams.extend(res)

        def _q_score(item: dict[str, Any]) -> int:
            m = re.search(r"(\d{3,4})", item["quality"])
            return int(m.group(1)) if m else (9999 if item["format"] == "hls" else 0)

        all_streams.sort(key=_q_score, reverse=True)

        payload = {
            "ready": len(all_streams) > 0,
            "bridge_connected": True,
            "reason": "ok" if all_streams else "no_streams_returned",
            "streams": all_streams,
            "captions": [],
        }
        if all_streams:
            self._stream_cache.set(cache_key, payload)
        return payload
