"""Guessing at an account is throttled without locking its owner out."""

from __future__ import annotations

import uuid
from collections import Counter
from http.cookies import SimpleCookie
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from starlette.requests import Request
from starlette.responses import Response

from app.api.v1 import auth
from app.core import rate_limit
from app.core.client_ip import rate_limit_address
from app.core.exceptions import RateLimitedError


class _Pipeline:
    def __init__(self, hits: Counter[str]) -> None:
        self._hits = hits
        self._key = ""

    def incr(self, key: str) -> None:
        self._key = key

    def expire(self, *_args: object, **_kwargs: object) -> None: ...

    async def execute(self) -> tuple[int, bool]:
        self._hits[self._key] += 1
        return self._hits[self._key], True


@pytest.fixture(autouse=True)
def _redis(monkeypatch: pytest.MonkeyPatch) -> None:
    hits: Counter[str] = Counter()
    monkeypatch.setattr(
        rate_limit, "get_redis", lambda: SimpleNamespace(pipeline=lambda: _Pipeline(hits))
    )
    monkeypatch.setattr(auth.settings, "login_rate_limit", "10/minute")


def _account(password_hash: str = "hash-1") -> SimpleNamespace:
    return SimpleNamespace(id=uuid.uuid4(), password_hash=password_hash)


def _device_cookie(user: SimpleNamespace) -> str:
    response = Response()
    auth.set_device_cookie(response, user)  # type: ignore[arg-type]
    cookie = SimpleCookie(response.headers["set-cookie"])[auth.DEVICE_COOKIE_NAME]
    assert cookie["httponly"]
    return cookie.value


async def _attempts(user: SimpleNamespace, ip: str, count: int, cookie: str = "") -> int:
    """How many of ``count`` sign-in attempts were let through."""
    headers = [(b"cookie", f"{auth.DEVICE_COOKIE_NAME}={cookie}".encode())] if cookie else []
    request = Request({"type": "http", "client": (ip, 1), "headers": headers})
    service = SimpleNamespace(users=SimpleNamespace(get_by_identifier=AsyncMock(return_value=user)))
    allowed = 0
    for _ in range(count):
        try:
            await auth._limit_sign_in(request, "alice", service)  # type: ignore[arg-type]
        except RateLimitedError:
            continue
        allowed += 1
    return allowed


async def test_one_address_cannot_lock_an_account() -> None:
    user = _account()
    assert await _attempts(user, "203.0.113.1", 500) == 10
    assert await _attempts(user, "198.51.100.1", 1) == 1  # the owner, on a new computer


async def test_many_addresses_are_stopped_but_a_known_browser_still_gets_in() -> None:
    user = _account()
    cookie = _device_cookie(user)
    allowed = sum([await _attempts(user, f"203.0.113.{n}", 10) for n in range(20)])
    assert allowed == 30
    assert await _attempts(user, "203.0.113.1", 1, cookie) == 1
    assert await _attempts(user, "203.0.113.1", 50, cookie) == 9  # still limited itself


async def test_a_device_mark_is_worthless_for_another_account_or_an_old_password() -> None:
    user = _account()
    cookie = _device_cookie(user)
    await _attempts(user, "203.0.113.1", 10)
    assert await _attempts(_account(), "203.0.113.1", 1, cookie) == 0
    user.password_hash = "hash-2"
    assert await _attempts(user, "203.0.113.1", 1, cookie) == 0
    assert await _attempts(user, "203.0.113.1", 1, "forged") == 0


def test_an_ipv6_visitor_is_counted_by_network() -> None:
    assert rate_limit_address("2001:db8:1:2::1") == rate_limit_address("2001:db8:1:2:ffff::9")
    assert rate_limit_address("2001:db8:1:2::1") != rate_limit_address("2001:db8:1:3::1")
    assert rate_limit_address("192.0.2.7") == "192.0.2.7"
