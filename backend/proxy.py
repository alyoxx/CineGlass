"""CORS-free pooled video stream proxy (MP4 Range + HLS M3U8 rewrite) & SRT-to-WebVTT converter."""

from __future__ import annotations

import ipaddress
import re
import socket
from typing import AsyncIterator, Optional
from urllib.parse import urljoin, urlencode, urlparse

import httpx
from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import Response, StreamingResponse

from backend.http_pool import get_http_client

router = APIRouter(prefix="/api/proxy", tags=["proxy"])

_SRT_TIMESTAMP_RE = re.compile(
    r"(\d{1,2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}),(\d{3})"
)
_BLOCKED_HOSTNAMES = {"localhost", "metadata.google.internal"}
_DEFAULT_UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "Chrome/128.0.0.0 Safari/537.36"
)


def validate_external_url(raw_url: str) -> str:
    """Ensure proxy target uses http(s) and does not point to private/loopback networks."""
    parsed = urlparse(raw_url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise HTTPException(status_code=400, detail="Invalid upstream URL")

    hostname = parsed.hostname.lower()
    if hostname in _BLOCKED_HOSTNAMES or hostname.endswith(".local"):
        raise HTTPException(status_code=403, detail="Blocked upstream host")

    try:
        resolved_ips = socket.getaddrinfo(hostname, None)
        for _, _, _, _, sockaddr in resolved_ips:
            ip_obj = ipaddress.ip_address(sockaddr[0])
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_multicast
                or ip_obj.is_reserved
            ):
                raise HTTPException(status_code=403, detail="Blocked private network address")
    except socket.gaierror as exc:
        raise HTTPException(status_code=400, detail="Unable to resolve upstream host") from exc

    return raw_url


def convert_srt_to_vtt(raw_bytes: bytes) -> str:
    """Decode SRT bytes (UTF-8 / Windows-1256 Arabic / Latin-1) and convert to WebVTT."""
    text: Optional[str] = None
    for encoding in ("utf-8-sig", "utf-8", "cp1256", "cp1252", "latin-1"):
        try:
            text = raw_bytes.decode(encoding)
            break
        except UnicodeDecodeError:
            continue

    if text is None:
        text = raw_bytes.decode("utf-8", errors="replace")

    normalized = text.replace("\r\n", "\n").replace("\r", "\n").strip()
    if normalized.upper().startswith("WEBVTT"):
        return normalized + "\n"

    blocks = re.split(r"\n{2,}", normalized)
    vtt_cues: list[str] = ["WEBVTT", ""]

    for block in blocks:
        lines = [line for line in block.split("\n") if line.strip() != ""]
        if not lines:
            continue
        if lines[0].strip().isdigit() and len(lines) > 1:
            lines = lines[1:]
        lines[0] = _SRT_TIMESTAMP_RE.sub(r"\1.\2 --> \3.\4", lines[0])
        vtt_cues.append("\n".join(lines))
        vtt_cues.append("")

    return "\n".join(vtt_cues)


def rewrite_m3u8_manifest(
    manifest_text: str,
    base_url: str,
    referer: Optional[str],
    cookie: Optional[str],
    ua: Optional[str],
) -> str:
    """Rewrite relative and absolute URIs inside HLS manifests to route through /api/proxy/stream."""
    output_lines: list[str] = []

    def _wrap(target_uri: str) -> str:
        absolute = urljoin(base_url, target_uri)
        params: dict[str, str] = {"url": absolute}
        if referer:
            params["referer"] = referer
        if cookie:
            params["cookie"] = cookie
        if ua:
            params["ua"] = ua
        return f"/api/proxy/stream?{urlencode(params)}"

    uri_attr_re = re.compile(r'URI="([^"]+)"')
    for raw_line in manifest_text.splitlines():
        line = raw_line.strip()
        if not line:
            output_lines.append(raw_line)
            continue
        if line.startswith("#"):
            rewritten = uri_attr_re.sub(lambda m: f'URI="{_wrap(m.group(1))}"', raw_line)
            output_lines.append(rewritten)
        else:
            output_lines.append(_wrap(line))

    return "\n".join(output_lines) + "\n"


@router.get("/subtitle")
async def proxy_subtitle(
    url: str = Query(..., description="Upstream SRT or VTT subtitle URL"),
    referer: Optional[str] = Query(default=None),
) -> Response:
    safe_url = validate_external_url(url)
    client = get_http_client()
    headers = {"User-Agent": _DEFAULT_UA}
    if referer:
        headers["Referer"] = referer

    try:
        upstream = await client.get(safe_url, headers=headers)
        upstream.raise_for_status()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Subtitle fetch failed: {exc}") from exc

    vtt_payload = convert_srt_to_vtt(upstream.content)
    return Response(
        content=vtt_payload.encode("utf-8"),
        media_type="text/vtt; charset=utf-8",
        headers={
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=3600",
        },
    )


@router.get("/stream")
async def proxy_stream(
    request: Request,
    url: str = Query(..., description="Upstream MP4 or M3U8 stream URL"),
    referer: Optional[str] = Query(default=None),
    cookie: Optional[str] = Query(default=None),
    ua: Optional[str] = Query(default=None),
) -> Response:
    safe_url = validate_external_url(url)
    upstream_headers: dict[str, str] = {
        "User-Agent": ua or _DEFAULT_UA,
    }
    if referer:
        upstream_headers["Referer"] = referer
    if cookie:
        upstream_headers["Cookie"] = cookie
    if range_hdr := request.headers.get("range"):
        upstream_headers["Range"] = range_hdr

    client = get_http_client()
    req = client.build_request("GET", safe_url, headers=upstream_headers)
    upstream = await client.send(req, stream=True)

    content_type = upstream.headers.get("content-type", "application/octet-stream").lower()
    is_hls = ".m3u8" in safe_url.lower() or "mpegurl" in content_type

    if is_hls:
        raw_bytes = await upstream.aread()
        await upstream.aclose()
        rewritten = rewrite_m3u8_manifest(
            raw_bytes.decode("utf-8", errors="replace"),
            str(upstream.url),
            referer,
            cookie,
            ua,
        )
        return Response(
            content=rewritten,
            status_code=upstream.status_code,
            media_type="application/vnd.apple.mpegurl",
            headers={"Access-Control-Allow-Origin": "*"},
        )

    passthrough_headers = {"Access-Control-Allow-Origin": "*", "Accept-Ranges": "bytes"}
    for key in ("content-length", "content-range", "content-type"):
        if val := upstream.headers.get(key):
            passthrough_headers[key.title()] = val

    async def _stream_chunks() -> AsyncIterator[bytes]:
        try:
            async for chunk in upstream.aiter_bytes(chunk_size=65536):
                yield chunk
        finally:
            await upstream.aclose()

    return StreamingResponse(
        _stream_chunks(),
        status_code=upstream.status_code,
        headers=passthrough_headers,
        media_type=upstream.headers.get("content-type", "video/mp4"),
    )
