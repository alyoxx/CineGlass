"""Bridge layer for walterwhite-69/Moviebox-API (search, detail enrichment, streams & captions)."""

from __future__ import annotations

import asyncio
import os
import re
import socket
import subprocess
import sys
from pathlib import Path
from typing import Any, Optional
from urllib.parse import urlencode

import httpx

from backend.cache import TTLCache
from backend.metadata_service import strip_html

DEFAULT_MOVIEBOX_URL = os.environ.get("MOVIEBOX_API_URL", "http://127.0.0.1:8001").rstrip("/")
DEFAULT_MOVIEBOX_DIR = os.environ.get(
    "MOVIEBOX_API_DIR",
    str(Path.home() / ".cineglass" / "Moviebox-API"),
)


def _normalize_title(title: str) -> str:
    return re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", title.lower()).strip()


def _is_port_open(host: str, port: int) -> bool:
    try:
        with socket.create_connection((host, port), timeout=0.6):
            return True
    except OSError:
        return False


def _pick_moviebox_python(moviebox_dir: Path) -> str:
    candidates = [
        Path.home() / ".cineglass" / "moviebox-venv" / "bin" / "python",
        moviebox_dir / "venv" / "bin" / "python",
        moviebox_dir / ".venv" / "bin" / "python",
        Path(sys.executable),
    ]
    for candidate in candidates:
        if candidate.exists():
            return str(candidate)
    return sys.executable


def _detect_moviebox_entry(moviebox_dir: Path) -> str:
    """Detect the FastAPI/ASGI entry module inside walterwhite-69/Moviebox-API."""
    candidates = [
        ("api.py", "api:app"),
        ("main.py", "main:app"),
        ("app.py", "app:app"),
        ("server.py", "server:app"),
    ]
    for filename, target in candidates:
        file_path = moviebox_dir / filename
        if file_path.exists():
            try:
                content = file_path.read_text(encoding="utf-8", errors="ignore")
                if "FastAPI" in content or "app =" in content or "app=" in content:
                    return target
            except OSError:
                return target
    for filename, target in candidates:
        if (moviebox_dir / filename).exists():
            return target
    return "main:app"


def _extract_image_url(val: Any) -> Optional[str]:
    if isinstance(val, str) and val.strip().startswith(("http://", "https://", "//")):
        return f"https:{val.strip()}" if val.strip().startswith("//") else val.strip()
    if isinstance(val, dict):
        for k in ("url", "src", "original", "large", "medium", "image"):
            nested = val.get(k)
            if isinstance(nested, str) and nested.strip():
                return f"https:{nested.strip()}" if nested.strip().startswith("//") else nested.strip()
    return None


def _parse_genres(raw_genre: Any) -> list[str]:
    if isinstance(raw_genre, list):
        return [str(g).strip() for g in raw_genre if str(g).strip()][:5]
    if isinstance(raw_genre, str) and raw_genre.strip():
        return [g.strip() for g in re.split(r"[,/|]+", raw_genre) if g.strip()][:5]
    return []


def _parse_runtime_minutes(raw_duration: Any) -> Optional[int]:
    if raw_duration is None:
        return None
    if isinstance(raw_duration, str):
        m = re.search(r"(\d+)", raw_duration)
        if not m:
            return None
        val = int(m.group(1))
    elif isinstance(raw_duration, (int, float)):
        val = int(raw_duration)
    else:
        return None
    if val <= 0:
        return None
    # Moviebox sometimes returns duration in seconds (e.g. 7200s -> 120m)
    return val // 60 if val > 400 else val


def _normalize_moviebox_item(item: dict[str, Any]) -> Optional[dict[str, Any]]:
    subject_id = str(item.get("subject_id") or item.get("subjectId") or item.get("id") or "").strip()
    if not subject_id:
        return None

    raw_type = str(item.get("subjectType") or item.get("type") or "").lower()
    is_series = raw_type in {"2", "tv", "series", "show"}

    poster = (
        _extract_image_url(item.get("poster"))
        or _extract_image_url(item.get("cover"))
        or _extract_image_url(item.get("posterUrl"))
        or _extract_image_url(item.get("poster_url"))
        or _extract_image_url(item.get("image"))
        or _extract_image_url(item.get("thumbnail"))
        or _extract_image_url(item.get("thumb"))
    )
    banner = (
        _extract_image_url(item.get("backdrop"))
        or _extract_image_url(item.get("banner"))
        or _extract_image_url(item.get("stills"))
        or poster
    )

    release = str(item.get("releaseDate") or item.get("year") or "")
    year_match = re.search(r"(19|20)\d{2}", release)
    year = year_match.group(0) if year_match else (release[:4] if len(release) >= 4 else None)

    rating_raw = item.get("imdbRatingValue") or item.get("imdb_rating") or item.get("rating") or item.get("score")
    try:
        rating = round(float(rating_raw), 1) if rating_raw else None
        if rating is not None and rating <= 0:
            rating = None
    except (TypeError, ValueError):
        rating = None

    genres = _parse_genres(item.get("genres") or item.get("genre") or item.get("category"))
    summary = strip_html(
        item.get("description")
        or item.get("overview")
        or item.get("synopsis")
        or item.get("plot")
        or item.get("intro")
    )

    return {
        "id": f"moviebox:{subject_id}",
        "subject_id": subject_id,
        "tvmaze_id": None,
        "anilist_id": None,
        "title": item.get("title") or item.get("name") or "Untitled",
        "media_type": "series" if is_series else "movie",
        "year": year,
        "rating": rating,
        "genres": genres,
        "runtime": _parse_runtime_minutes(item.get("duration") or item.get("runtime")),
        "network": item.get("countryName") or item.get("country") or None,
        "poster": poster,
        "poster_medium": poster,
        "banner": banner,
        "summary": summary,
        "source": "moviebox",
    }


class MovieboxBridge:
    """Manages and queries the walterwhite-69/Moviebox-API service."""

    def __init__(self, base_url: str = DEFAULT_MOVIEBOX_URL) -> None:
        self.base_url = base_url.rstrip("/")
        self._process: Optional[subprocess.Popen[bytes]] = None
        self._stream_cache = TTLCache(max_entries=256, default_ttl=300)
        self._meta_cache = TTLCache(max_entries=512, default_ttl=900)
        self._client = httpx.AsyncClient(
            limits=httpx.Limits(max_connections=64, max_keepalive_connections=16),
            timeout=httpx.Timeout(18.0, connect=4.0),
            headers={"Accept": "application/json", "User-Agent": "CineGlass/1.0"},
        )

    async def start_managed_service(self) -> bool:
        """Auto-start Moviebox-API if installed locally and not already running."""
        if await self.is_healthy():
            return True

        if "127.0.0.1:8001" not in self.base_url and "localhost:8001" not in self.base_url:
            return False

        moviebox_dir = Path(DEFAULT_MOVIEBOX_DIR)
        if not moviebox_dir.exists():
            local_fallback = Path.cwd() / "Moviebox-API"
            if local_fallback.exists():
                moviebox_dir = local_fallback
            else:
                return False

        if _is_port_open("127.0.0.1", 8001):
            return await self.is_healthy()

        python_bin = _pick_moviebox_python(moviebox_dir)
        entry_module = _detect_moviebox_entry(moviebox_dir)
        cmd = [python_bin, "-m", "uvicorn", entry_module, "--host", "127.0.0.1", "--port", "8001"]

        log_dir = Path.home() / ".cineglass"
        log_dir.mkdir(parents=True, exist_ok=True)
        log_file_path = log_dir / "moviebox.log"

        try:
            log_handle = open(log_file_path, "ab")
            self._process = subprocess.Popen(
                cmd,
                cwd=str(moviebox_dir),
                stdout=log_handle,
                stderr=log_handle,
            )
            log_handle.close()
            for _ in range(16):
                if self._process.poll() is not None:
                    return False
                await asyncio.sleep(0.35)
                if await self.is_healthy():
                    return True
        except OSError:
            return False
        return False

    async def close(self) -> None:
        await self._client.aclose()
        if self._process and self._process.poll() is None:
            self._process.terminate()
            try:
                self._process.wait(timeout=4)
            except subprocess.TimeoutExpired:
                self._process.kill()

    async def is_healthy(self) -> bool:
        try:
            resp = await self._client.get(self.base_url, timeout=1.8)
            return resp.status_code < 500
        except httpx.HTTPError:
            return False

    async def search(self, query: str) -> list[dict[str, Any]]:
        clean = query.strip()
        if not clean:
            return []
        cache_key = f"mb:search:{clean.lower()}"
        cached = self._meta_cache.get(cache_key)
        if cached is not None:
            return cached

        data: Any = None
        for endpoint in (f"{self.base_url}/search", f"{self.base_url}/api/search"):
            try:
                resp = await self._client.get(endpoint, params={"q": clean, "page": 1})
                if resp.status_code < 400:
                    data = resp.json()
                    break
            except httpx.HTTPError:
                continue

        if data is None:
            return []

        if isinstance(data, list):
            raw_items = data
        elif isinstance(data, dict):
            nested = data.get("data") if isinstance(data.get("data"), dict) else {}
            raw_items = (
                data.get("results")
                or data.get("items")
                or data.get("subjectList")
                or nested.get("items")
                or nested.get("subjectList")
                or (data.get("data") if isinstance(data.get("data"), list) else [])
                or []
            )
        else:
            raw_items = []

        normalized: list[dict[str, Any]] = []
        for item in raw_items:
            if not isinstance(item, dict):
                continue
            norm = _normalize_moviebox_item(item)
            if norm:
                self._meta_cache.set(f"mb:item:{norm['subject_id']}", norm)
                normalized.append(norm)

        if normalized:
            self._meta_cache.set(cache_key, normalized)
        return normalized

    async def get_movie_details(self, subject_id: str) -> dict[str, Any]:
        cache_key = f"mb:detail:{subject_id}"
        cached = self._meta_cache.get(cache_key)
        if cached is not None:
            return cached

        base_item = self._meta_cache.get(f"mb:item:{subject_id}") or {
            "id": f"moviebox:{subject_id}",
            "subject_id": subject_id,
            "tvmaze_id": None,
            "anilist_id": None,
            "title": "Movie",
            "media_type": "movie",
            "year": None,
            "rating": None,
            "genres": [],
            "poster": None,
            "poster_medium": None,
            "banner": None,
            "summary": "",
            "source": "moviebox",
        }

        detail_raw: Any = None
        for endpoint in (f"{self.base_url}/detail/{subject_id}", f"{self.base_url}/api/detail/{subject_id}"):
            try:
                resp = await self._client.get(endpoint, timeout=8.0)
                if resp.status_code < 400:
                    detail_raw = resp.json()
                    break
            except httpx.HTTPError:
                continue

        merged = dict(base_item)
        cast: list[dict[str, Any]] = []

        if isinstance(detail_raw, dict):
            inner = detail_raw.get("subject") or detail_raw.get("data") or detail_raw
            if isinstance(inner, dict):
                parsed = _normalize_moviebox_item({**inner, "subject_id": subject_id})
                if parsed:
                    for key, val in parsed.items():
                        if val:
                            merged[key] = val

                raw_cast = (
                    detail_raw.get("stars")
                    or detail_raw.get("staffList")
                    or detail_raw.get("cast")
                    or inner.get("stars")
                    or inner.get("staffList")
                    or []
                )
                if isinstance(raw_cast, list):
                    for member in raw_cast[:12]:
                        if not isinstance(member, dict):
                            continue
                        name = member.get("name") or member.get("staffName")
                        if not name:
                            continue
                        cast.append(
                            {
                                "name": name,
                                "character": member.get("character") or member.get("role") or "Cast",
                                "photo": _extract_image_url(member.get("avatarUrl") or member.get("avatar") or member.get("photo")),
                            }
                        )

        result = {
            **merged,
            "seasons": [],
            "episodes": [],
            "cast": cast,
        }
        return self._meta_cache.set(cache_key, result)

    async def get_popular_movies(self) -> list[dict[str, Any]]:
        cache_key = "mb:popular:movies"
        cached = self._meta_cache.get(cache_key)
        if cached is not None:
            return cached

        if not await self.is_healthy():
            return []

        results = await self.search("2025")
        movies = [m for m in results if m.get("media_type") == "movie"]
        if len(movies) < 6:
            extra = await self.search("movie")
            seen = {m["subject_id"] for m in movies}
            for item in extra:
                if item.get("media_type") == "movie" and item["subject_id"] not in seen:
                    movies.append(item)
                    seen.add(item["subject_id"])
        return self._meta_cache.set(cache_key, movies[:16])

    async def get_episodes(self, subject_id: str) -> dict[str, Any]:
        resp = await self._client.get(f"{self.base_url}/episodes/{subject_id}")
        resp.raise_for_status()
        return resp.json()

    async def match_subject(self, title: str, year: Optional[str], media_type: str) -> Optional[dict[str, Any]]:
        candidates = await self.search(title)
        if not candidates:
            return None
        target = _normalize_title(title)
        scored: list[tuple[int, dict[str, Any]]] = []
        for item in candidates:
            score = 0
            cand_title = _normalize_title(item.get("title") or "")
            if cand_title == target:
                score += 10
            elif target in cand_title or cand_title in target:
                score += 5
            if year and item.get("year") == str(year):
                score += 4
            if item.get("media_type") == media_type:
                score += 2
            scored.append((score, item))
        scored.sort(key=lambda pair: pair[0], reverse=True)
        return scored[0][1]

    @staticmethod
    def _build_proxy_stream_url(raw_url: str, headers: Optional[dict[str, str]] = None) -> str:
        params: dict[str, str] = {"url": raw_url}
        if headers:
            if headers.get("Referer"):
                params["referer"] = headers["Referer"]
            if headers.get("Cookie"):
                params["cookie"] = headers["Cookie"]
        return f"/api/proxy/stream?{urlencode(params)}"

    @staticmethod
    def _build_proxy_subtitle_url(raw_url: str) -> str:
        return f"/api/proxy/subtitle?{urlencode({'url': raw_url})}"

    @staticmethod
    def _extract_streams(payload: Any) -> list[dict[str, Any]]:
        if isinstance(payload, list):
            raw_streams = payload
            headers: dict[str, str] = {}
        elif isinstance(payload, dict):
            raw_streams = (
                payload.get("streams")
                or payload.get("sources")
                or payload.get("downloads")
                or payload.get("data")
                or ([payload] if payload.get("url") else [])
            )
            headers = payload.get("headers") if isinstance(payload.get("headers"), dict) else {}
        else:
            return []

        streams: list[dict[str, Any]] = []
        for entry in raw_streams:
            if not isinstance(entry, dict):
                continue
            url = entry.get("url") or entry.get("src") or entry.get("stream_url")
            if not url:
                continue
            entry_headers = entry.get("headers") if isinstance(entry.get("headers"), dict) else headers
            quality = str(entry.get("resolution") or entry.get("quality") or entry.get("label") or "Auto")
            stream_format = str(entry.get("format") or entry.get("type") or "").lower()
            is_hls = ".m3u8" in url.lower() or "hls" in stream_format or "mpegurl" in stream_format
            streams.append(
                {
                    "quality": quality,
                    "format": "hls" if is_hls else "mp4",
                    "raw_url": url,
                    "proxy_url": MovieboxBridge._build_proxy_stream_url(url, entry_headers),
                    "size": entry.get("size"),
                }
            )

        def _res_score(item: dict[str, Any]) -> int:
            match = re.search(r"(\d{3,4})", item["quality"])
            return int(match.group(1)) if match else (9999 if item["format"] == "hls" else 0)

        streams.sort(key=_res_score, reverse=True)
        return streams

    @staticmethod
    def _extract_captions(payload: Any) -> list[dict[str, Any]]:
        if isinstance(payload, list):
            raw_captions = payload
        elif isinstance(payload, dict):
            raw_captions = payload.get("captions") or payload.get("subtitles") or payload.get("data") or []
        else:
            return []

        captions: list[dict[str, Any]] = []
        for entry in raw_captions:
            if not isinstance(entry, dict):
                continue
            url = entry.get("url") or entry.get("src")
            if not url:
                continue
            lang = str(entry.get("lan") or entry.get("lang") or entry.get("srclang") or "en")
            label = str(entry.get("lanName") or entry.get("label") or entry.get("language") or lang.upper())
            captions.append(
                {
                    "lang": lang,
                    "label": label,
                    "raw_url": url,
                    "proxy_url": MovieboxBridge._build_proxy_subtitle_url(url),
                    "default": lang.lower().startswith("ar"),
                }
            )

        captions.sort(
            key=lambda c: (
                0 if c["lang"].lower().startswith("ar") else 1 if c["lang"].lower().startswith("en") else 2,
                c["label"],
            )
        )
        return captions

    async def resolve_media(
        self,
        title: str,
        media_type: str = "series",
        year: Optional[str] = None,
        subject_id: Optional[str] = None,
        season: Optional[int] = None,
        episode: Optional[int] = None,
    ) -> dict[str, Any]:
        cache_key = f"mb:{title.lower()}:{media_type}:{subject_id or ''}:s{season or 0}e{episode or 0}"
        cached = self._stream_cache.get(cache_key)
        if cached is not None:
            return cached

        healthy = await self.is_healthy()
        if not healthy:
            return {
                "ready": False,
                "bridge_connected": False,
                "reason": "moviebox_offline",
                "moviebox_url": self.base_url,
                "subject_id": subject_id,
                "streams": [],
                "captions": [],
            }

        resolved_subject_id = subject_id
        if not resolved_subject_id:
            match = await self.match_subject(title=title, year=year, media_type=media_type)
            if not match:
                return {
                    "ready": False,
                    "bridge_connected": True,
                    "reason": "not_found_on_moviebox",
                    "moviebox_url": self.base_url,
                    "subject_id": None,
                    "streams": [],
                    "captions": [],
                }
            resolved_subject_id = match["subject_id"]

        params: dict[str, Any] = {}
        if media_type == "series" and season is not None and episode is not None:
            params = {"se": season, "ep": episode}

        stream_req = self._client.get(f"{self.base_url}/api/stream/{resolved_subject_id}", params=params)
        captions_req = self._client.get(f"{self.base_url}/api/stream/{resolved_subject_id}/captions", params=params)

        stream_res, captions_res = await asyncio.gather(stream_req, captions_req, return_exceptions=True)

        streams: list[dict[str, Any]] = []
        captions: list[dict[str, Any]] = []

        if isinstance(stream_res, httpx.Response) and stream_res.status_code < 400:
            streams = self._extract_streams(stream_res.json())

        if isinstance(captions_res, httpx.Response) and captions_res.status_code < 400:
            captions = self._extract_captions(captions_res.json())

        payload = {
            "ready": len(streams) > 0,
            "bridge_connected": True,
            "reason": "ok" if streams else "no_streams_returned",
            "moviebox_url": self.base_url,
            "subject_id": resolved_subject_id,
            "streams": streams,
            "captions": captions,
        }
        if streams:
            self._stream_cache.set(cache_key, payload)
        return payload
