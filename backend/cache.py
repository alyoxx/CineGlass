"""Lightweight bounded in-memory TTL cache for high-throughput FastAPI endpoints."""

from __future__ import annotations

import time
from collections import OrderedDict
from typing import Any, Optional


class TTLCache:
    """Bounded LRU + TTL in-memory cache with O(1) lookup."""

    def __init__(self, max_entries: int = 512, default_ttl: int = 600) -> None:
        self._max_entries = max_entries
        self._default_ttl = default_ttl
        self._store: OrderedDict[str, tuple[float, Any]] = OrderedDict()

    def get(self, key: str) -> Optional[Any]:
        entry = self._store.get(key)
        if entry is None:
            return None
        expires_at, value = entry
        if time.monotonic() > expires_at:
            self._store.pop(key, None)
            return None
        self._store.move_to_end(key)
        return value

    def set(self, key: str, value: Any, ttl: Optional[int] = None) -> Any:
        ttl_sec = self._default_ttl if ttl is None else ttl
        if key in self._store:
            self._store.move_to_end(key)
        self._store[key] = (time.monotonic() + ttl_sec, value)
        while len(self._store) > self._max_entries:
            self._store.popitem(last=False)
        return value

    def clear(self) -> None:
        self._store.clear()
