"""Managed Cloudflare Quick Tunnel (cloudflared) service for CineGlass."""

from __future__ import annotations

import asyncio
import os
import platform
import re
import shutil
import stat
import subprocess
from pathlib import Path
from typing import Any, Optional

import httpx

_TRY_URL_RE = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com", re.IGNORECASE)


def _cloudflared_download_url() -> Optional[str]:
    system = platform.system().lower()
    machine = platform.machine().lower()

    if system == "linux":
        if machine in {"x86_64", "amd64"}:
            return "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"
        if machine in {"aarch64", "arm64"}:
            return "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64"
        if machine.startswith("arm"):
            return "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm"
    elif system == "darwin":
        if machine in {"arm64", "aarch64"}:
            return "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-arm64.tgz"
        return "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-amd64.tgz"
    elif system == "windows":
        return "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
    return None


class CloudflareTunnelManager:
    """Spawns and monitors `cloudflared tunnel --url http://127.0.0.1:<port>`."""

    def __init__(self) -> None:
        self._process: Optional[asyncio.subprocess.Process] = None
        self._reader_task: Optional[asyncio.Task[None]] = None
        self._status: str = "idle"  # idle | installing | starting | connected | error
        self._public_url: Optional[str] = None
        self._error: Optional[str] = None
        self._lock = asyncio.Lock()

    @staticmethod
    def _local_bin_path() -> Path:
        exe = "cloudflared.exe" if platform.system().lower() == "windows" else "cloudflared"
        return Path.home() / ".cineglass" / "bin" / exe

    def find_binary(self) -> Optional[str]:
        found = shutil.which("cloudflared")
        if found:
            return found
        local_bin = self._local_bin_path()
        if local_bin.is_file() and os.access(local_bin, os.X_OK):
            return str(local_bin)
        return None

    async def _ensure_binary(self) -> Optional[str]:
        existing = self.find_binary()
        if existing:
            return existing

        dl_url = _cloudflared_download_url()
        if not dl_url or dl_url.endswith(".tgz"):
            return None

        target = self._local_bin_path()
        target.parent.mkdir(parents=True, exist_ok=True)
        self._status = "installing"
        self._error = None

        try:
            async with httpx.AsyncClient(follow_redirects=True, timeout=60.0) as client:
                async with client.stream("GET", dl_url) as resp:
                    resp.raise_for_status()
                    tmp = target.with_suffix(".tmp")
                    with open(tmp, "wb") as f:
                        async for chunk in resp.aiter_bytes(65536):
                            f.write(chunk)
                    tmp.replace(target)
            target.chmod(target.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
            return str(target)
        except Exception as exc:
            self._error = f"تعذر تنزيل cloudflared تلقائياً: {exc}"
            self._status = "error"
            return None

    def snapshot(self) -> dict[str, Any]:
        alive = self._process is not None and self._process.returncode is None
        if not alive and self._status in {"starting", "connected"}:
            self._status = "idle"
            self._public_url = None
        return {
            "active": alive and self._status == "connected",
            "status": self._status,
            "url": self._public_url,
            "error": self._error,
            "cloudflared_available": self.find_binary() is not None,
        }

    async def _watch_output(self, proc: asyncio.subprocess.Process) -> None:
        streams = [s for s in (proc.stderr, proc.stdout) if s is not None]

        async def _read_stream(stream: asyncio.StreamReader) -> None:
            while True:
                line_bytes = await stream.readline()
                if not line_bytes:
                    break
                line = line_bytes.decode("utf-8", errors="replace").strip()
                match = _TRY_URL_RE.search(line)
                if match:
                    self._public_url = match.group(0)
                    self._status = "connected"
                    self._error = None

        try:
            await asyncio.gather(*(_read_stream(s) for s in streams))
            rc = await proc.wait()
            if self._status != "idle" and rc not in (0, -15, -9, None) and not self._public_url:
                self._status = "error"
                self._error = f"cloudflared exited with code {rc}"
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            self._status = "error"
            self._error = str(exc)

    async def start(self, port: int) -> dict[str, Any]:
        async with self._lock:
            snap = self.snapshot()
            if snap["active"] and snap["url"]:
                return snap

            await self._stop_unlocked()
            binary = await self._ensure_binary()
            if not binary:
                if self._status != "error":
                    self._status = "error"
                    self._error = (
                        "لم يتم العثور على أداة cloudflared. ثبّتها على النظام لتفعيل رابط الإنترنت."
                    )
                return self.snapshot()

            self._status = "starting"
            self._public_url = None
            self._error = None

            try:
                proc = await asyncio.create_subprocess_exec(
                    binary,
                    "tunnel",
                    "--url",
                    f"http://127.0.0.1:{port}",
                    "--no-autoupdate",
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                )
                self._process = proc
                self._reader_task = asyncio.create_task(self._watch_output(proc))

                # Wait briefly (up to 10s) for trycloudflare.com URL to appear
                for _ in range(40):
                    if self._public_url or proc.returncode is not None:
                        break
                    await asyncio.sleep(0.25)

                return self.snapshot()
            except Exception as exc:
                self._status = "error"
                self._error = str(exc)
                return self.snapshot()

    async def _stop_unlocked(self) -> None:
        if self._reader_task and not self._reader_task.done():
            self._reader_task.cancel()
            try:
                await self._reader_task
            except asyncio.CancelledError:
                pass
        self._reader_task = None

        if self._process and self._process.returncode is None:
            self._process.terminate()
            try:
                await asyncio.wait_for(self._process.wait(), timeout=3.0)
            except asyncio.TimeoutError:
                self._process.kill()
        self._process = None
        self._public_url = None
        self._status = "idle"
        self._error = None

    async def stop(self) -> dict[str, Any]:
        async with self._lock:
            await self._stop_unlocked()
            return self.snapshot()

    async def close(self) -> None:
        await self.stop()
