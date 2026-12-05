"""TVmaze API metadata service (keyless, pooled async client, bounded TTL cache)."""

from __future__ import annotations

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


def _normalize_show(show: dict[str, Any]) -> dict[str, Any]:
    image = show.get("image") or {}
    rating = (show.get("rating") or {}).get("average")
    network = show.get("network") or show.get("webChannel") or {}
    premiered = show.get("premiered") or ""
    year = premiered[:4] if len(premiered) >= 4 else None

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
        "banner": image.get("original") or image.get("medium"),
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

    def __init__(self, ttl_seconds: int = 600) -> None:
        self._cache = TTLCache(max_entries=320, default_ttl=ttl_seconds)

    async def close(self) -> None:
        # Shared pool closed centrally in app lifespan
        return None

    async def search_shows(self, query: str, limit: int = 12) -> list[dict[str, Any]]:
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
        return self._cache.set(cache_key, results)

    async def get_catalog(self) -> dict[str, Any]:
        cache_key = "tvmaze:catalog:home"
        cached = self._cache.get(cache_key)
        if cached is not None:
            return cached

        client = get_http_client()
        shows_resp = await client.get(f"{TVMAZE_BASE}/shows", params={"page": 0})
        shows_resp.raise_for_status()
        raw_shows: list[dict[str, Any]] = shows_resp.json()

        with_images = [
            _normalize_show(s)
            for s in raw_shows
            if isinstance(s, dict) and (s.get("image") or {}).get("original")
        ]
        with_images.sort(
            key=lambda x: (x["rating"] or 0.0, 1 if x["status"] == "Running" else 0),
            reverse=True,
        )

        featured = with_images[0] if with_images else None
        trending = with_images[:18]
        sci_fi = [s for s in with_images if "Science-Fiction" in s["genres"] or "Thriller" in s["genres"]][:12]
        drama = [s for s in with_images if "Drama" in s["genres"]][:12]
        comedy = [s for s in with_images if "Comedy" in s["genres"]][:12]

        payload = {
            "featured": featured,
            "trending": trending,
            "collections": [
                {"id": "trending", "title": "الأعلى تقييماً", "items": trending[:12]},
                {"id": "scifi", "title": "خيال علمي وإثارة", "items": sci_fi},
                {"id": "drama", "title": "دراما مختارة", "items": drama},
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
            params=[("embed[]", "seasons"), ("embed[]", "episodes"), ("embed[]", "cast")],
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
