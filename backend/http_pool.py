"""Shared HTTPX AsyncClient connection pool for low-latency external requests."""

from __future__ import annotations

import httpx

_SHARED_LIMITS = httpx.Limits(max_connections=120, max_keepalive_connections=32, keepalive_expiry=30.0)
_DEFAULT_HEADERS = {
    "Accept": "application/json",
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36",
}

_shared_client: httpx.AsyncClient | None = None


def get_http_client() -> httpx.AsyncClient:
    """Return a singleton pooled AsyncClient with HTTP/1.1 & HTTP/2 keepalive."""
    global _shared_client
    if _shared_client is None or _shared_client.is_closed:
        _shared_client = httpx.AsyncClient(
            limits=_SHARED_LIMITS,
            timeout=httpx.Timeout(15.0, connect=5.0, read=15.0),
            headers=_DEFAULT_HEADERS,
            follow_redirects=True,
        )
    return _shared_client


async def close_http_client() -> None:
    global _shared_client
    if _shared_client is not None and not _shared_client.is_closed:
        await _shared_client.aclose()
        _shared_client = None
