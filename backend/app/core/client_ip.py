"""Work out the real client address behind trusted reverse proxies.

Every browser request reaches the API through the Next.js server, so without this
all visitors share one address: one person's failed sign-ins use up everyone's
allowance, and the audit log names the proxy instead of the visitor.

Only the hops listed in ``WIKIHUB_TRUSTED_PROXIES`` are believed. The header is
read from the right, because each proxy appends the address it saw: whatever a
visitor wrote themselves stays on the left and is never reached.
"""

from __future__ import annotations

import asyncio
import ipaddress
import time
from collections.abc import Sequence

from starlette.types import ASGIApp, Receive, Scope, Send

IpAddress = ipaddress.IPv4Address | ipaddress.IPv6Address
IpNetwork = ipaddress.IPv4Network | ipaddress.IPv6Network

#: A container keeps its name but not its address when it is recreated.
_RESOLVE_TTL_SECONDS = 30.0


def parse_ip(value: str) -> IpAddress | None:
    try:
        address = ipaddress.ip_address(value.strip())
    except ValueError:
        return None
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        return address.ipv4_mapped
    return address


def rate_limit_address(value: str) -> str:
    """The part of an address one visitor cannot vary.

    A single IPv6 connection is handed a whole /64, so counting full addresses
    would give its owner as many attempts as they like.
    """
    address = parse_ip(value)
    if isinstance(address, ipaddress.IPv6Address):
        return str(ipaddress.ip_network((address, 64), strict=False))
    return value


def client_address(peer: str, forwarded_for: Sequence[str], trusted: Sequence[IpNetwork]) -> str:
    """The nearest address in the chain that is not one of our own proxies."""

    def is_trusted(address: IpAddress) -> bool:
        return any(address in network for network in trusted)

    current = parse_ip(peer)
    if current is None:
        return peer
    hops = [hop for value in forwarded_for for hop in value.split(",") if hop.strip()]
    while hops and is_trusted(current):
        previous = parse_ip(hops.pop())
        if previous is None:
            break
        current = previous
    return str(current)


class TrustedProxyMiddleware:
    """Replace ``scope["client"]`` with the visitor's address, HTTP and WebSocket."""

    def __init__(self, app: ASGIApp, proxies: Sequence[str]) -> None:
        self.app = app
        self._networks: list[IpNetwork] = []
        self._hostnames: list[str] = []
        for entry in proxies:
            try:
                self._networks.append(ipaddress.ip_network(entry, strict=False))
            except ValueError:
                self._hostnames.append(entry)
        self._resolved: list[IpNetwork] = []
        self._resolved_at: float | None = None

    async def _trusted(self) -> list[IpNetwork]:
        now = time.monotonic()
        if self._hostnames and (
            self._resolved_at is None or now - self._resolved_at > _RESOLVE_TTL_SECONDS
        ):
            self._resolved_at = now
            loop = asyncio.get_running_loop()
            resolved: list[IpNetwork] = []
            for name in self._hostnames:
                try:
                    infos = await loop.getaddrinfo(name, None)
                except OSError:
                    continue
                for info in infos:
                    address = parse_ip(str(info[4][0]))
                    if address is not None:
                        resolved.append(ipaddress.ip_network(address))
            self._resolved = resolved
        return [*self._networks, *self._resolved]

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        client = scope.get("client")
        if scope["type"] in ("http", "websocket") and client:
            forwarded = [
                value.decode("latin-1")
                for name, value in scope.get("headers", [])
                if name.lower() == b"x-forwarded-for"
            ]
            if forwarded:
                address = client_address(client[0], forwarded, await self._trusted())
                scope = {**scope, "client": (address, client[1])}
        await self.app(scope, receive, send)
