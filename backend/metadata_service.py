"""TVmaze API metadata service (keyless, pooled async client, bounded TTL cache, real backdrops)."""

from __future__ import annotations

import asyncio
import html
import re
from typing import Any, Optional

from backend.cache import TTLCache
from backend.http_pool import get_http_client

TVMAZE_BASE = "https://api.tvmaze.com"
_HTML_TAG_RE = re.compile(r"<[^>]+>")


def strip_html(raw: Optional[str]) -> str:
    """Safely strip HTML tags and unescape entities from external summaries."""
    if not raw:
        return ""
    cleaned = _HTML_TAG_RE.sub("", raw)
    return html.unescape(cleaned).strip()


def _extract_background_from_images(images: Any) -> Optional[str]:
    if not isinstance(images, list):
        return None
    backgrounds = [img for img in images if isinstance(img, dict) and img.get("type") == "background"]
    if not backgrounds:
        return None
    # Prefer main background if marked, otherwise first high-res background
    backgrounds.sort(key=lambda i: (1 if i.get("main") else 0), reverse=True)
    for bg in backgrounds:
        resolutions = bg.get("resolutions") or {}
        original = (resolutions.get("original") or {}).get("url")
        medium = (resolutions.get("medium") or {}).get("url")
        if original or medium:
            return original or medium
    return None


def _normalize_show(show: dict[str, Any], backdrop_url: Optional[str] = None) -> dict[str, Any]:
    image = show.get("image") or {}
    rating = (show.get("rating") or {}).get("average")
    network = show.get("network") or show.get("webChannel") or {}
    premiered = show.get("premiered") or ""
    year = premiered[:4] if len(premiered) >= 4 else None
    embedded_images = (show.get("_embedded") or {}).get("images")
    resolved_bg = backdrop_url or _extract_background_from_images(embedded_images)

    return {
        "id": f"tvmaze:{show.get('id')}",
        "tvmaze_id": show.get("id"),
        "anilist_id": None,
        "subject_id": None,
        "title": show.get("name") or "Untitled",
        "media_type": "series",
        "year": year,
        "rating": rating,
        "genres": show.get("genres") or [],
        "language": show.get("language") or "English",
        "status": show.get("status") or "",
        "runtime": show.get("runtime") or show.get("averageRuntime"),
        "network": network.get("name"),
        "poster": image.get("original") or image.get("medium"),
        "poster_medium": image.get("medium") or image.get("original"),
        "banner": resolved_bg or image.get("original") or image.get("medium"),
        "summary": strip_html(show.get("summary")),
        "source": "tvmaze",
    }


def _normalize_episode(ep: dict[str, Any]) -> dict[str, Any]:
    image = ep.get("image") or {}
    rating = (ep.get("rating") or {}).get("average")
    return {
        "id": ep.get("id"),
        "name": ep.get("name") or f"Episode {ep.get('number', '')}",
        "season": ep.get("season") or 1,
        "number": ep.get("number") or 1,
        "airdate": ep.get("airdate"),
        "runtime": ep.get("runtime"),
        "rating": rating,
        "still": image.get("original") or image.get("medium"),
        "summary": strip_html(ep.get("summary")),
    }


class TVmazeMetadataService:
    """Asynchronous client for TVmaze API backed by shared connection pool & TTL cache."""

    def __init__(self, ttl_seconds: int = 900) -> None:
        self._cache = TTLCache(max_entries=640, default_ttl=ttl_seconds)

    async def close(self) -> None:
        return None

    async def _fetch_show_backdrop(self, tvmaze_id: int) -> Optional[str]:
        cache_key = f"tvmaze:bg:{tvmaze_id}"
        cached = self._cache.get(cache_key)
        if cached is not None:
            return cached or None

        client = get_http_client()
        try:
            resp = await client.get(f"{TVMAZE_BASE}/shows/{tvmaze_id}/images", timeout=6.0)
            if resp.status_code != 200:
                self._cache.set(cache_key, "")
                return None
            bg = _extract_background_from_images(resp.json())
            self._cache.set(cache_key, bg or "")
            return bg
        except Exception:
            return None

    async def _enrich_backdrops(self, items: list[dict[str, Any]], limit: int = 30) -> None:
        targets = [item for item in items[:limit] if item.get("tvmaze_id")]
        if not targets:
            return
        tasks = [self._fetch_show_backdrop(int(item["tvmaze_id"])) for item in targets]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        for item, bg in zip(targets, results):
            if isinstance(bg, str) and bg:
                item["banner"] = bg

    async def search_shows(self, query: str, limit: int = 14) -> list[dict[str, Any]]:
        clean_q = query.strip()
        if not clean_q:
            return []
        cache_key = f"tvmaze:search:{clean_q.lower()}:{limit}"
        cached = self._cache.get(cache_key)
        if cached is not None:
            return cached

        client = get_http_client()
        resp = await client.get(f"{TVMAZE_BASE}/search/shows", params={"q": clean_q})
        resp.raise_for_status()
        items = resp.json()
        results = [
            _normalize_show(item["show"])
            for item in items[:limit]
            if isinstance(item, dict) and item.get("show")
        ]
        await self._enrich_backdrops(results, limit=6)
        return self._cache.set(cache_key, results)

    async def get_catalog(self) -> dict[str, Any]:
        cache_key = "tvmaze:catalog:home:v2"
        cached = self._cache.get(cache_key)
        if cached is not None:
            return cached

        client = get_http_client()
        # Fetch multiple TVmaze directory pages concurrently for a much larger library
        page_tasks = [client.get(f"{TVMAZE_BASE}/shows", params={"page": page}) for page in (0, 1, 2)]
        page_resps = await asyncio.gather(*page_tasks, return_exceptions=True)

        raw_shows: list[dict[str, Any]] = []
        for resp in page_resps:
            if not isinstance(resp, Exception) and getattr(resp, "status_code", 0) == 200:
                data = resp.json()
                if isinstance(data, list):
                    raw_shows.extend(data)

        seen_ids: set[int] = set()
        with_images: list[dict[str, Any]] = []
        for s in raw_shows:
            if not isinstance(s, dict):
                continue
            sid = s.get("id")
            if not isinstance(sid, int) or sid in seen_ids:
                continue
            if not (s.get("image") or {}).get("original"):
                continue
            seen_ids.add(sid)
            with_images.append(_normalize_show(s))

        with_images.sort(
            key=lambda x: (x["rating"] or 0.0, 1 if x["status"] == "Running" else 0),
            reverse=True,
        )

        # Enrich top shows with genuine widescreen TVmaze backgrounds
        await self._enrich_backdrops(with_images, limit=32)

        featured = with_images[0] if with_images else None
        trending = with_images[:40]
        scifi = [
            s for s in with_images
            if "Science-Fiction" in s["genres"] or "Thriller" in s["genres"]
        ][:20]
        drama = [s for s in with_images if "Drama" in s["genres"]][:20]
        crime = [
            s for s in with_images
            if "Crime" in s["genres"] or "Mystery" in s["genres"]
        ][:20]
        action = [
            s for s in with_images
            if "Action" in s["genres"] or "Adventure" in s["genres"]
        ][:20]
        comedy = [s for s in with_images if "Comedy" in s["genres"]][:20]

        payload = {
            "featured": featured,
            "trending": trending,
            "collections": [
                {"id": "trending", "title": "الأعلى تقييماً", "items": trending[:20]},
                {"id": "scifi", "title": "خيال علمي وإثارة", "items": scifi},
                {"id": "drama", "title": "دراما مختارة", "items": drama},
                {"id": "crime", "title": "جريمة وغموض", "items": crime},
                {"id": "action", "title": "أكشن ومغامرة", "items": action},
                {"id": "comedy", "title": "كوميديا", "items": comedy},
            ],
        }
        return self._cache.set(cache_key, payload)

    async def get_show_details(self, tvmaze_id: int) -> dict[str, Any]:
        cache_key = f"tvmaze:show:{tvmaze_id}"
        cached = self._cache.get(cache_key)
        if cached is not None:
            return cached

        client = get_http_client()
        resp = await client.get(
            f"{TVMAZE_BASE}/shows/{tvmaze_id}",
            params=[
                ("embed[]", "seasons"),
                ("embed[]", "episodes"),
                ("embed[]", "cast"),
                ("embed[]", "images"),
            ],
        )
        resp.raise_for_status()
        raw = resp.json()
        normalized = _normalize_show(raw)
        embedded = raw.get("_embedded") or {}

        seasons_raw = embedded.get("seasons") or []
        episodes_raw = embedded.get("episodes") or []
        cast_raw = embedded.get("cast") or []

        seasons = [
            {
                "id": s.get("id"),
                "number": s.get("number") or 1,
                "name": s.get("name") or f"Season {s.get('number', 1)}",
                "episodeOrder": s.get("episodeOrder"),
                "premiereDate": s.get("premiereDate"),
                "poster": (s.get("image") or {}).get("original") or normalized["poster"],
                "summary": strip_html(s.get("summary")),
            }
            for s in seasons_raw
        ]

        episodes = [_normalize_episode(ep) for ep in episodes_raw if ep.get("season", 0) > 0]

        cast = []
        for member in cast_raw[:12]:
            person = member.get("person") or {}
            char = member.get("character") or {}
            cast.append(
                {
                    "name": person.get("name"),
                    "character": char.get("name"),
                    "photo": (person.get("image") or {}).get("medium"),
                }
            )

        payload = {
            **normalized,
            "seasons": seasons,
            "episodes": episodes,
            "cast": cast,
        }
        return self._cache.set(cache_key, payload)
