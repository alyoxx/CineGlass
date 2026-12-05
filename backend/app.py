"""FastAPI application entrypoint for CineGlass."""

from __future__ import annotations

import asyncio
import os
import socket
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from backend.metadata_service import TVmazeMetadataService
from backend.moviebox_bridge import MovieboxBridge
from backend.proxy import router as proxy_router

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

    print("\n\033[38;5;221m  ✦ CineGlass\033[0m  \033[2mApple-Inspired Streaming Studio\033[0m", flush=True)
    print("  ─────────────────────────────────────────────────────", flush=True)
    print(f"  \033[1mLocal:\033[0m      \033[36m{local_url}\033[0m", flush=True)
    print(f"  \033[1mNetwork:\033[0m    \033[36m{lan_url}\033[0m", flush=True)
    print(f"  \033[1mMoviebox:\033[0m   {moviebox_url}", flush=True)
    print("  ─────────────────────────────────────────────────────\n", flush=True)


metadata_service = TVmazeMetadataService()
moviebox_bridge = MovieboxBridge()


@asynccontextmanager
async def lifespan(_: FastAPI):
    port = int(os.environ.get("CINEGLASS_PORT", "8000"))
    print_startup_banner(port=port, moviebox_url=moviebox_bridge.base_url)

    async def _boot_moviebox() -> None:
        try:
            ok = await moviebox_bridge.start_managed_service()
            state = "Connected" if ok else "Standby (check ~/.cineglass/moviebox.log)"
            print(f"  \033[2mMoviebox bridge:\033[0m {state}", flush=True)
        except Exception as exc:
            print(f"  \033[2mMoviebox bridge error:\033[0m {exc}", flush=True)

    bg_task = asyncio.create_task(_boot_moviebox())
    try:
        yield
    finally:
        bg_task.cancel()
        await asyncio.gather(metadata_service.close(), moviebox_bridge.close(), return_exceptions=True)


app = FastAPI(title="CineGlass", version="1.0.0", lifespan=lifespan)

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
    }


@app.get("/api/catalog")
async def catalog() -> dict[str, object]:
    try:
        data = await metadata_service.get_catalog()
        bridge_ok = await moviebox_bridge.is_healthy()
        return {**data, "bridge_connected": bridge_ok}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"TVmaze catalog error: {exc}") from exc


@app.get("/api/search")
async def search(q: str = Query(..., min_length=1, max_length=120)) -> dict[str, object]:
    tvmaze_task = metadata_service.search_shows(q, limit=12)
    moviebox_task = moviebox_bridge.search(q)
    tvmaze_results, moviebox_results = await asyncio.gather(
        tvmaze_task, moviebox_task, return_exceptions=True
    )

    series_items = tvmaze_results if isinstance(tvmaze_results, list) else []
    mb_items = moviebox_results if isinstance(moviebox_results, list) else []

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

    combined = series_items + movies + extra_series
    return {"query": q, "results": combined[:24]}


@app.get("/api/show/{tvmaze_id}")
async def show_details(tvmaze_id: int) -> dict[str, object]:
    try:
        return await metadata_service.get_show_details(tvmaze_id)
    except Exception as exc:
        raise HTTPException(status_code=404, detail=f"Show not found: {exc}") from exc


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
