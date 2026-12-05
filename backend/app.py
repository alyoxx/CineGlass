"""FastAPI application entrypoint for CineGlass (ORJSON + GZip + Pooled HTTPX + Cloudflare Tunnel)."""

from __future__ import annotations

import asyncio
import os
import socket
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

try:
    from fastapi.responses import ORJSONResponse as DefaultFastAPIResponse
except Exception:
    DefaultFastAPIResponse = JSONResponse

from backend.anime_service import AnimeService
from backend.http_pool import close_http_client
from backend.metadata_service import TVmazeMetadataService
from backend.moviebox_bridge import MovieboxBridge
from backend.proxy import router as proxy_router
from backend.tunnel_service import CloudflareTunnelManager

BASE_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = BASE_DIR / "dist"
STATIC_DIR = BASE_DIR / "backend" / "static"


def _resolve_frontend_dir() -> Optional[Path]:
    if (DIST_DIR / "index.html").is_file():
        return DIST_DIR
    if (STATIC_DIR / "index.html").is_file():
        return STATIC_DIR
    return None


def get_lan_ip() -> str:
    """Detect the host machine's active LAN IPv4 address."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            return sock.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def print_startup_banner(port: int, moviebox_url: str) -> None:
    lan_ip = get_lan_ip()
    local_url = f"http://127.0.0.1:{port}"
    lan_url = f"http://{lan_ip}:{port}"

    print("\n\033[38;5;221m  ✦ CineGlass\033[0m  \033[2mCinema Streaming Studio\033[0m", flush=True)
    print("  ─────────────────────────────────────────────────────", flush=True)
    print(f"  \033[1mLocal:\033[0m      \033[36m{local_url}\033[0m", flush=True)
    print(f"  \033[1mNetwork:\033[0m    \033[36m{lan_url}\033[0m", flush=True)
    print(f"  \033[1mMoviebox:\033[0m   {moviebox_url}", flush=True)
    print("  ─────────────────────────────────────────────────────\n", flush=True)


metadata_service = TVmazeMetadataService()
anime_service = AnimeService()
moviebox_bridge = MovieboxBridge()
tunnel_manager = CloudflareTunnelManager()


@asynccontextmanager
async def lifespan(_: FastAPI):
    port = int(os.environ.get("CINEGLASS_PORT", "8000"))
    print_startup_banner(port=port, moviebox_url=moviebox_bridge.base_url)

    async def _boot_background() -> None:
        try:
            await moviebox_bridge.start_managed_service()
        except Exception:
            pass
        if os.environ.get("CINEGLASS_TUNNEL") == "1":
            try:
                snap = await tunnel_manager.start(port)
                if snap.get("url"):
                    print(f"  \033[1mPublic Tunnel:\033[0m \033[32m{snap['url']}\033[0m\n", flush=True)
            except Exception:
                pass

    bg_task = asyncio.create_task(_boot_background())
    try:
        yield
    finally:
        bg_task.cancel()
        await asyncio.gather(
            metadata_service.close(),
            moviebox_bridge.close(),
            tunnel_manager.close(),
            close_http_client(),
            return_exceptions=True,
        )


app = FastAPI(
    title="CineGlass",
    version="1.2.0",
    lifespan=lifespan,
    default_response_class=DefaultFastAPIResponse,
)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(proxy_router)


@app.get("/api/health")
async def health() -> dict[str, object]:
    bridge_ok = await moviebox_bridge.is_healthy()
    return {
        "status": "ok",
        "service": "CineGlass",
        "moviebox_connected": bridge_ok,
        "moviebox_url": moviebox_bridge.base_url,
        "lan_ip": get_lan_ip(),
        "tunnel": tunnel_manager.snapshot(),
    }


@app.get("/api/tunnel/status")
async def tunnel_status() -> dict[str, object]:
    return tunnel_manager.snapshot()


@app.post("/api/tunnel/start")
async def tunnel_start() -> dict[str, object]:
    port = int(os.environ.get("CINEGLASS_PORT", "8000"))
    return await tunnel_manager.start(port)


@app.post("/api/tunnel/stop")
async def tunnel_stop() -> dict[str, object]:
    return await tunnel_manager.stop()


@app.get("/api/catalog")
async def catalog() -> dict[str, object]:
    tvmaze_res, anime_res, bridge_ok, popular_movies = await asyncio.gather(
        metadata_service.get_catalog(),
        anime_service.get_catalog(),
        moviebox_bridge.is_healthy(),
        moviebox_bridge.get_popular_movies(),
        return_exceptions=True,
    )

    tv_data = tvmaze_res if isinstance(tvmaze_res, dict) else {"featured": None, "trending": [], "collections": []}
    anime_data = anime_res if isinstance(anime_res, dict) else {"trending": [], "collections": []}
    movies_list = popular_movies if isinstance(popular_movies, list) else []

    # Build multi-slide Hero Carousel mixing real-backdropped Series & AniList Anime
    hero_items: list[dict[str, object]] = []
    tv_trending = tv_data.get("trending") or []
    anime_trending = anime_data.get("trending") or []
    for idx in range(4):
        if idx < len(tv_trending):
            hero_items.append(tv_trending[idx])
        if idx < len(anime_trending):
            hero_items.append(anime_trending[idx])

    collections = list(tv_data.get("collections") or [])
    anime_cols = list(anime_data.get("collections") or [])
    if len(anime_cols) >= 1:
        collections.insert(1, anime_cols[0])
    if len(anime_cols) >= 2:
        collections.insert(min(4, len(collections)), anime_cols[1])
    if movies_list:
        collections.insert(2, {"id": "moviebox-movies", "title": "أفلام Moviebox المختارة", "items": movies_list})

    return {
        "featured": tv_data.get("featured"),
        "hero_items": hero_items[:6],
        "trending": tv_trending,
        "collections": collections,
        "bridge_connected": bridge_ok if isinstance(bridge_ok, bool) else False,
    }


@app.get("/api/movies/popular")
async def movies_popular() -> dict[str, object]:
    movies = await moviebox_bridge.get_popular_movies()
    return {"results": movies}


@app.get("/api/movie/{subject_id}")
async def movie_details(subject_id: str) -> dict[str, object]:
    try:
        return await moviebox_bridge.get_movie_details(subject_id)
    except Exception as exc:
        raise HTTPException(status_code=404, detail=f"Movie not found: {exc}") from exc


@app.get("/api/search")
async def search(q: str = Query(..., min_length=1, max_length=120)) -> dict[str, object]:
    tvmaze_res, anime_res, mb_res = await asyncio.gather(
        metadata_service.search_shows(q, limit=12),
        anime_service.search(q),
        moviebox_bridge.search(q),
        return_exceptions=True,
    )

    series_items = tvmaze_res if isinstance(tvmaze_res, list) else []
    anime_items = anime_res if isinstance(anime_res, list) else []
    mb_items = mb_res if isinstance(mb_res, list) else []

    series_by_title = {item["title"].strip().lower(): item for item in series_items}
    movies: list[dict[str, object]] = []
    extra_series: list[dict[str, object]] = []

    for mb in mb_items:
        key = str(mb.get("title", "")).strip().lower()
        if mb.get("media_type") == "series" and key in series_by_title:
            series_by_title[key]["subject_id"] = mb["subject_id"]
        elif mb.get("media_type") == "movie":
            movies.append(mb)
        else:
            extra_series.append(mb)

    combined = movies + anime_items[:8] + series_items + extra_series
    return {"query": q, "results": combined[:32]}


@app.get("/api/show/{tvmaze_id}")
async def show_details(tvmaze_id: int) -> dict[str, object]:
    try:
        return await metadata_service.get_show_details(tvmaze_id)
    except Exception as exc:
        raise HTTPException(status_code=404, detail=f"Show not found: {exc}") from exc


@app.get("/api/anime/catalog")
async def anime_catalog() -> dict[str, object]:
    try:
        return await anime_service.get_catalog()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AniList catalog error: {exc}") from exc


@app.get("/api/anime/search")
async def anime_search(q: str = Query(..., min_length=1, max_length=120)) -> dict[str, object]:
    try:
        results = await anime_service.search(q)
        return {"query": q, "results": results}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AniList search error: {exc}") from exc


@app.get("/api/anime/resolve")
async def anime_resolve(
    title: str = Query(..., min_length=1),
    romaji: Optional[str] = Query(default=None),
    episode: int = Query(default=1, ge=1),
) -> dict[str, object]:
    return await anime_service.resolve_episode(title=title, romaji_title=romaji, episode=episode)


@app.get("/api/anime/{anilist_id}")
async def anime_details(anilist_id: int) -> dict[str, object]:
    try:
        return await anime_service.get_details(anilist_id)
    except Exception as exc:
        raise HTTPException(status_code=404, detail=f"Anime not found: {exc}") from exc


@app.get("/api/moviebox/episodes/{subject_id}")
async def moviebox_episodes(subject_id: str) -> dict[str, object]:
    try:
        return await moviebox_bridge.get_episodes(subject_id)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Moviebox episodes error: {exc}") from exc


@app.get("/api/resolve")
async def resolve_stream(
    title: str = Query(..., min_length=1),
    media_type: str = Query(default="series"),
    year: Optional[str] = Query(default=None),
    subject_id: Optional[str] = Query(default=None),
    season: Optional[int] = Query(default=None, ge=1),
    episode: Optional[int] = Query(default=None, ge=1),
) -> dict[str, object]:
    return await moviebox_bridge.resolve_media(
        title=title,
        media_type=media_type,
        year=year,
        subject_id=subject_id,
        season=season,
        episode=episode,
    )


FRONTEND_DIR = _resolve_frontend_dir()

if FRONTEND_DIR is not None:
    assets_dir = FRONTEND_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")
    src_assets_dir = FRONTEND_DIR / "src" / "assets"
    if src_assets_dir.exists():
        app.mount("/src/assets", StaticFiles(directory=str(src_assets_dir)), name="src_assets")

    @app.get("/{full_path:path}")
    async def spa_fallback(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        resolved_root = FRONTEND_DIR.resolve()
        candidate = (resolved_root / full_path).resolve()
        if full_path and candidate.is_relative_to(resolved_root) and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(resolved_root / "index.html")
else:
    @app.get("/")
    async def missing_frontend() -> HTMLResponse:
        return HTMLResponse(
            "<h1>CineGlass backend is running</h1><p>Frontend bundle not found. Run <code>npm run build</code>.</p>",
            status_code=200,
        )
