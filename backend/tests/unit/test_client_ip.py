"""Which address counts as the visitor's when requests come through a proxy."""

from __future__ import annotations

import ipaddress

import pytest

from app.core.client_ip import TrustedProxyMiddleware, client_address

FRONTEND = [ipaddress.ip_network("172.18.0.5")]


@pytest.mark.parametrize(
    ("peer", "forwarded", "expected"),
    [
        ("172.18.0.5", ["203.0.113.9"], "203.0.113.9"),
        # A visitor cannot pick their own address: what they wrote is on the left.
        ("172.18.0.5", ["1.2.3.4, 203.0.113.9"], "203.0.113.9"),
        ("172.18.0.5", ["1.2.3.4", "203.0.113.9"], "203.0.113.9"),
        # Connecting straight to the API, the header means nothing.
        ("203.0.113.9", ["1.2.3.4"], "203.0.113.9"),
        ("::ffff:172.18.0.5", ["::ffff:203.0.113.9"], "203.0.113.9"),
        ("172.18.0.5", ["not-an-address"], "172.18.0.5"),
        ("172.18.0.5", [], "172.18.0.5"),
        ("testclient", ["1.2.3.4"], "testclient"),
    ],
)
def test_client_address(peer: str, forwarded: list[str], expected: str) -> None:
    assert client_address(peer, forwarded, FRONTEND) == expected


async def test_middleware_resolves_host_names_and_rewrites_the_client() -> None:
    seen: list[tuple[str, int] | None] = []

    async def app(scope, _receive, _send) -> None:
        seen.append(scope.get("client"))

    middleware = TrustedProxyMiddleware(app, ["localhost", "no-such-host.invalid", "10.0.0.0/8"])
    headers = [(b"x-forwarded-for", b"203.0.113.9")]
    for scope in (
        {"type": "http", "client": ("127.0.0.1", 5), "headers": headers},
        {"type": "websocket", "client": ("10.1.2.3", 6), "headers": headers},
        {"type": "http", "client": ("192.0.2.1", 7), "headers": headers},
        {"type": "http", "client": ("127.0.0.1", 8), "headers": []},
        {"type": "lifespan"},
    ):
        await middleware(scope, None, None)
    assert seen == [
        ("203.0.113.9", 5),
        ("203.0.113.9", 6),
        ("192.0.2.1", 7),
        ("127.0.0.1", 8),
        None,
    ]
