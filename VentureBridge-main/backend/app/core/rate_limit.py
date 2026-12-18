"""In-process sliding-window limiter (design section 9). Single worker only."""

import math
import threading
import time
from collections import deque

from fastapi import Depends, Request

from app.core.config import settings
from app.core.errors import ApiError


def client_ip(request: Request) -> str:
    if settings.TRUSTED_PROXY:
        xff = request.headers.get("x-forwarded-for", "")
        parts = [p.strip() for p in xff.split(",") if p.strip()]
        if parts:
            return parts[-1]
    return request.client.host if request.client else "unknown"


class SlidingWindow:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, window_s: float, now: float | None = None) -> float | None:
        """Record a hit. Returns None if allowed, else seconds until a slot frees."""
        now = time.monotonic() if now is None else now
        with self._lock:
            dq = self._hits.setdefault(key, deque())
            while dq and dq[0] <= now - window_s:
                dq.popleft()
            if len(dq) >= limit:
                return max(0.0, dq[0] + window_s - now)
            dq.append(now)
            return None

    def count(self, key: str, window_s: float, now: float | None = None) -> int:
        now = time.monotonic() if now is None else now
        with self._lock:
            dq = self._hits.get(key)
            if not dq:
                return 0
            while dq and dq[0] <= now - window_s:
                dq.popleft()
            if not dq:
                self._hits.pop(key, None)
                return 0
            return len(dq)

    def add(self, key: str, now: float | None = None) -> None:
        now = time.monotonic() if now is None else now
        with self._lock:
            self._hits.setdefault(key, deque()).append(now)

    def clear(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)

    def prune(self, window_s: float) -> None:
        now = time.monotonic()
        with self._lock:
            for k in list(self._hits):
                dq = self._hits[k]
                while dq and dq[0] <= now - window_s:
                    dq.popleft()
                if not dq:
                    del self._hits[k]


limiter = SlidingWindow()


def raise_limited(retry_after: float) -> None:
    secs = max(1, math.ceil(retry_after))
    raise ApiError(429, "RATE_LIMITED", "Too many requests. Please wait and try again.", headers={"Retry-After": str(secs)})


def check(name: str, key: str, limit: int, window_s: float) -> None:
    wait = limiter.hit(f"{name}:{key}", limit, window_s)
    if wait is not None:
        raise_limited(wait)


def ip_limit(name: str, limit: int, window_s: float):
    def dep(request: Request) -> None:
        check(name, client_ip(request), limit, window_s)

    return Depends(dep)


def rate_limit(name: str, limit: int, window_s: float, key: str = "user", key_fn=None):
    """Dependency factory wrapping check(). key: 'user' (authenticated user id), 'ip', or 'custom' (key_fn(request))."""
    if key == "ip":
        def dep_ip(request: Request) -> None:
            check(name, client_ip(request), limit, window_s)

        return Depends(dep_ip)
    if key == "custom":
        if key_fn is None:
            raise ValueError("key_fn is required for key='custom'")

        def dep_custom(request: Request) -> None:
            check(name, key_fn(request), limit, window_s)

        return Depends(dep_custom)

    from app.api.deps import current_user  # local import: deps does not import this module

    def dep_user(user=Depends(current_user)) -> None:
        check(name, str(user.id), limit, window_s)

    return Depends(dep_user)
