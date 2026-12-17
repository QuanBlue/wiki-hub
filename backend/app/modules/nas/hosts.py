"""Which machines a NAS connection may reach - the server-side request guard.

A NAS connection makes *WikiHub's server* open a TCP connection to a host a
user typed. Unchecked, that turns every account into a probe of the server's
own network (the database, the object store, cloud metadata endpoints). So:

* an administrator lists the hostnames, addresses and CIDR ranges NAS devices
  live on, and nothing outside that list is ever contacted (empty list = none);
* loopback, link-local (which includes cloud metadata at 169.254.169.254),
  multicast and unspecified addresses are refused even if listed;
* the name is resolved once, here, and the connection is then made to that
  exact address - a DNS answer that changes between check and use cannot steer
  the connection somewhere else.
"""

from __future__ import annotations

import asyncio
import ipaddress
import re
import socket
from dataclasses import dataclass

from app.core.exceptions import ValidationError

_HOSTNAME = re.compile(
    r"^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$"
)
_PATTERN = re.compile(
    r"^(?:\*\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$"
)

IpNetwork = ipaddress.IPv4Network | ipaddress.IPv6Network
IpAddress = ipaddress.IPv4Address | ipaddress.IPv6Address


@dataclass(frozen=True, slots=True)
class AllowList:
    networks: tuple[IpNetwork, ...]
    #: Lower-case hostnames; ``*.corp.lan`` matches any name under ``corp.lan``.
    names: tuple[str, ...]

    @property
    def empty(self) -> bool:
        return not self.networks and not self.names

    def allows_name(self, host: str) -> bool:
        host = host.lower().rstrip(".")
        for pattern in self.names:
            if pattern.startswith("*."):
                if host.endswith(pattern[1:]) and host != pattern[2:]:
                    return True
            elif host == pattern:
                return True
        return False

    def allows_address(self, address: IpAddress) -> bool:
        return any(address in network for network in self.networks)


def parse_entry(entry: str) -> str:
    """Validate one administrator-entered allow-list line and return its canonical form."""
    value = entry.strip().lower()
    if not value:
        raise ValidationError("An allowed host entry is empty.", code="nas_allowlist_invalid")
    try:
        network = ipaddress.ip_network(value, strict=False)
    except ValueError:
        if not _PATTERN.match(value):
            raise ValidationError(
                f"'{entry.strip()}' is not a hostname, IP address or CIDR range.",
                code="nas_allowlist_invalid",
            ) from None
        return value
    if network.prefixlen == 0:
        raise ValidationError(
            "Allowing every address (/0) defeats the purpose of the list; "
            "enter the ranges your NAS devices are on.",
            code="nas_allowlist_invalid",
        )
    return str(network)


def build_allowlist(entries: list[str]) -> AllowList:
    networks: list[IpNetwork] = []
    names: list[str] = []
    for entry in entries:
        canonical = parse_entry(entry)
        try:
            networks.append(ipaddress.ip_network(canonical, strict=False))
        except ValueError:
            names.append(canonical)
    return AllowList(networks=tuple(networks), names=tuple(names))


def validate_host(host: str) -> str:
    """Syntax only: a hostname or an IPv4/IPv6 literal, no scheme, port or path."""
    value = host.strip().lower().strip("[]").rstrip(".")
    if not value:
        raise ValidationError("Enter the NAS address.", code="nas_host_invalid")
    try:
        ipaddress.ip_address(value)
    except ValueError:
        if not _HOSTNAME.match(value):
            raise ValidationError(
                "Enter only the NAS name or IP address, e.g. nas.local or 192.168.1.20.",
                code="nas_host_invalid",
            ) from None
    return value


def _never_reachable(address: IpAddress) -> bool:
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped is not None:
        address = address.ipv4_mapped
    return (
        address.is_loopback
        or address.is_link_local
        or address.is_multicast
        or address.is_unspecified
        or address.is_reserved
    )


async def _resolve(host: str) -> list[IpAddress]:
    try:
        return [ipaddress.ip_address(host)]
    except ValueError:
        pass
    loop = asyncio.get_running_loop()
    try:
        infos = await asyncio.wait_for(
            loop.getaddrinfo(host, None, type=socket.SOCK_STREAM), timeout=5
        )
    except (OSError, TimeoutError):
        raise ValidationError(
            f"The NAS name '{host}' could not be found. Check the address, or use its IP.",
            code="nas_host_unresolved",
        ) from None
    seen: dict[str, IpAddress] = {}
    for info in infos:
        raw = str(info[4][0]).split("%", 1)[0]
        seen.setdefault(raw, ipaddress.ip_address(raw))
    return list(seen.values())


async def resolve_allowed(host: str, allowlist: AllowList) -> str:
    """The address to connect to for ``host``, or a ``ValidationError`` saying why not."""
    host = validate_host(host)
    if allowlist.empty:
        raise ValidationError(
            "An administrator has not listed any NAS addresses yet, so no NAS can be reached.",
            code="nas_host_not_allowed",
        )
    addresses = await _resolve(host)
    usable = [address for address in addresses if not _never_reachable(address)]
    if not usable or len(usable) != len(addresses):
        raise ValidationError(
            "This address points at the WikiHub server itself or a reserved range.",
            code="nas_host_not_allowed",
        )
    by_name = allowlist.allows_name(host)
    if not by_name and not all(allowlist.allows_address(address) for address in usable):
        raise ValidationError(
            "This NAS address is not on the list your administrator allows.",
            code="nas_host_not_allowed",
        )
    # Prefer IPv4: SMB UNC paths take a bare IPv6 literal poorly.
    usable.sort(key=lambda address: address.version)
    return str(usable[0])
