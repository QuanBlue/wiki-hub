"""SSRF-safe URL extraction and OpenGraph link preview unfurling for chat messages."""

from __future__ import annotations

import asyncio
import ipaddress
import re
import time
import uuid
from typing import Any
from urllib.parse import urljoin, urlsplit, urlunsplit

import httpx
from bs4 import BeautifulSoup, Tag
from sqlalchemy.orm.attributes import flag_modified

from app.db.session import get_session_factory
from app.models.message import ChatMessage
from app.modules.messages.broker import publish_to_users

_URL_RE = re.compile(r"https?://[^\s<>'\"`]+", re.IGNORECASE)
_CACHE_TTL_SECONDS = 15 * 60
_CACHE_MAX_ENTRIES = 256
_MAX_HTML_BYTES = 256 * 1024
_MAX_REDIRECTS = 3
_HTTP_TIMEOUT = httpx.Timeout(4.0, connect=2.5)
_USER_AGENT = "Mozilla/5.0 (compatible; WikiHub/1.0)"
_BLOCKED_HOST_SUFFIXES = (".local", ".internal", ".localhost", ".arpa")
_ALLOWED_PORTS = frozenset({80, 443})
_UNFURL_SEMAPHORE = asyncio.Semaphore(4)

_PREVIEW_CACHE: dict[str, tuple[float, dict[str, Any] | None]] = {}


def _trim_url(raw: str) -> str:
    """Strip trailing sentence punctuation and unmatched closing brackets from a matched URL."""
    url = raw.rstrip(".,;:!?")
    pairs = (("(", ")"), ("[", "]"), ("{", "}"))
    for opener, closer in pairs:
        while url.endswith(closer) and url.count(closer) > url.count(opener):
            url = url[:-1].rstrip(".,;:!?")
    return url


def extract_all_urls(body: str) -> list[str]:
    """Return all unique ``http(s)://`` URLs present in ``body`` in order of appearance."""
    if not body:
        return []
    seen: set[str] = set()
    urls: list[str] = []
    for match in _URL_RE.finditer(body):
        candidate = _trim_url(match.group(0))
        parsed = urlsplit(candidate)
        if parsed.scheme.lower() in ("http", "https") and parsed.netloc and parsed.hostname:
            if candidate not in seen:
                seen.add(candidate)
                urls.append(candidate)
    return urls


def extract_first_url(body: str) -> str | None:
    """Return the first ``http(s)://`` URL in ``body``, or ``None``."""
    urls = extract_all_urls(body)
    return urls[0] if urls else None


def _truncate(value: str | None, limit: int) -> str | None:
    if not value:
        return None
    cleaned = " ".join(value.split()).strip()
    if not cleaned:
        return None
    return cleaned[:limit] if len(cleaned) <= limit else f"{cleaned[: limit - 1]}…"


def _resolve_http_url(candidate: str | None, base_url: str) -> str | None:
    if not candidate:
        return None
    stripped = candidate.strip()
    if not stripped:
        return None
    resolved = urljoin(base_url, stripped)
    parsed = urlsplit(resolved)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        return None
    return resolved[:1024]


async def _resolve_public_target(url: str) -> tuple[str, str, str] | None:
    """Validate public URL and pin resolved IP to defeat DNS rebinding.

    Returns ``(ip_pinned_url, host_header, ascii_sni_hostname)`` or ``None``.
    """
    parsed = urlsplit(url)
    scheme = parsed.scheme.lower()
    if scheme not in ("http", "https"):
        return None
    if parsed.username is not None or parsed.password is not None:
        return None
    try:
        port = parsed.port
    except ValueError:
        return None
    if port is not None and port not in _ALLOWED_PORTS:
        return None
    hostname = parsed.hostname
    if not hostname:
        return None
    host = hostname.lower().rstrip(".")
    if host == "localhost" or host.endswith(_BLOCKED_HOST_SUFFIXES):
        return None

    try:
        sni_host = host.encode("idna").decode("ascii")
    except UnicodeError:
        return None

    loop = asyncio.get_running_loop()
    target_port = port or (443 if scheme == "https" else 80)
    try:
        infos = await loop.getaddrinfo(host, target_port)
    except OSError:
        return None
    if not infos:
        return None

    chosen_ip: str | None = None
    for info in infos:
        raw_ip = str(info[4][0]).split("%", 1)[0]
        try:
            ip = ipaddress.ip_address(raw_ip)
        except ValueError:
            return None
        if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
            ip = ip.ipv4_mapped
        if (
            not ip.is_global
            or ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        ):
            return None
        if chosen_ip is None:
            chosen_ip = str(ip)

    if chosen_ip is None:  # pragma: no cover - infos checked non-empty above
        return None
    ip_host = f"[{chosen_ip}]" if ":" in chosen_ip else chosen_ip
    ip_netloc = f"{ip_host}:{port}" if port is not None else ip_host
    pinned_url = urlunsplit((scheme, ip_netloc, parsed.path or "/", parsed.query, ""))
    return pinned_url, parsed.netloc, sni_host


async def _is_public_url(url: str) -> bool:
    """Reject non-http(s), credentials, internal domains, non-web ports, and non-global IPs."""
    return (await _resolve_public_target(url)) is not None


def _get_cache_entry(url: str) -> tuple[bool, dict[str, Any] | None]:
    entry = _PREVIEW_CACHE.get(url)
    if entry is None:
        return False, None
    expires_at, payload = entry
    if time.monotonic() >= expires_at:
        _PREVIEW_CACHE.pop(url, None)
        return False, None
    return True, (dict(payload) if payload is not None else None)


def get_cached_link_preview(url: str) -> dict[str, Any] | None:
    """Return a cached preview dict synchronously if warm and non-empty."""
    hit, payload = _get_cache_entry(url)
    return payload if hit else None


def clear_link_preview_cache() -> None:
    """Clear the in-process link preview cache (primarily for tests)."""
    _PREVIEW_CACHE.clear()


def _store_cache(url: str, payload: dict[str, Any] | None) -> None:
    if url not in _PREVIEW_CACHE and len(_PREVIEW_CACHE) >= _CACHE_MAX_ENTRIES:
        oldest_key = next(iter(_PREVIEW_CACHE))
        _PREVIEW_CACHE.pop(oldest_key, None)
    _PREVIEW_CACHE[url] = (
        time.monotonic() + _CACHE_TTL_SECONDS,
        dict(payload) if payload is not None else None,
    )


def _meta_content(soup: BeautifulSoup, *keys: tuple[str, str]) -> str | None:
    for attr_name, attr_val in keys:
        tag = soup.find("meta", attrs={attr_name: attr_val})
        if isinstance(tag, Tag):
            raw = tag.get("content")
            if isinstance(raw, str) and raw.strip():
                return raw.strip()
    return None


def _parse_html_metadata(html_text: str, page_url: str, original_url: str) -> dict[str, Any] | None:
    soup = BeautifulSoup(html_text, "html.parser")
    raw_title = _meta_content(
        soup,
        ("property", "og:title"),
        ("name", "twitter:title"),
    )
    if not raw_title and soup.title and soup.title.string:
        raw_title = soup.title.string.strip()

    raw_desc = _meta_content(
        soup,
        ("property", "og:description"),
        ("name", "twitter:description"),
        ("name", "description"),
    )
    raw_image = _meta_content(
        soup,
        ("property", "og:image"),
        ("property", "og:image:secure_url"),
        ("name", "twitter:image"),
    )
    raw_site = _meta_content(soup, ("property", "og:site_name"))
    if not raw_site:
        host = (urlsplit(page_url).hostname or "").lower()
        raw_site = host.removeprefix("www.") or None

    raw_favicon: str | None = None
    for link in soup.find_all("link"):
        if not isinstance(link, Tag):  # pragma: no cover
            continue
        rel_val = link.get("rel")
        rels = [r.lower() for r in rel_val] if isinstance(rel_val, list) else [str(rel_val).lower()]
        if any(r in ("icon", "shortcut icon", "apple-touch-icon") for r in rels):
            href = link.get("href")
            if isinstance(href, str) and href.strip():
                raw_favicon = href.strip()
                break

    title = _truncate(raw_title, 200)
    description = _truncate(raw_desc, 320)
    image_url = _resolve_http_url(raw_image, page_url)
    site_name = _truncate(raw_site, 100)
    favicon_url = _resolve_http_url(raw_favicon, page_url)

    if not title and not description and not image_url:
        return None

    return {
        "url": original_url[:1024],
        "title": title,
        "description": description,
        "image_url": image_url,
        "site_name": site_name,
        "favicon_url": favicon_url,
    }


async def fetch_link_preview(url: str) -> dict[str, Any] | None:
    """Fetch and parse OpenGraph/HTML metadata for ``url`` safely."""
    hit, cached = _get_cache_entry(url)
    if hit:
        return cached

    target = await _resolve_public_target(url)
    if target is None:
        _store_cache(url, None)
        return None

    current_url = url
    current_target = target
    headers = {
        "User-Agent": _USER_AGENT,
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
    }
    try:
        async with (
            _UNFURL_SEMAPHORE,
            httpx.AsyncClient(
                timeout=_HTTP_TIMEOUT,
                follow_redirects=False,
                headers=headers,
            ) as client,
        ):
            for _ in range(_MAX_REDIRECTS + 1):
                pinned_url, host_header, sni_hostname = current_target
                async with client.stream(
                    "GET",
                    pinned_url,
                    headers={"Host": host_header},
                    extensions={"sni_hostname": sni_hostname},
                ) as resp:
                    if resp.status_code in (301, 302, 303, 307, 308):
                        location = resp.headers.get("location")
                        if not location:
                            return None
                        next_url = urljoin(current_url, location)
                        next_target = await _resolve_public_target(next_url)
                        if next_target is None:
                            _store_cache(url, None)
                            return None
                        current_url = next_url
                        current_target = next_target
                        continue

                    if resp.status_code >= 400:
                        return None
                    content_type = (resp.headers.get("content-type") or "").lower()
                    if (
                        "text/html" not in content_type
                        and "application/xhtml+xml" not in content_type
                    ):
                        _store_cache(url, None)
                        return None

                    chunks: list[bytes] = []
                    total = 0
                    async for chunk in resp.aiter_bytes():
                        chunks.append(chunk)
                        total += len(chunk)
                        if total >= _MAX_HTML_BYTES:
                            break
                    raw_html = b"".join(chunks)[:_MAX_HTML_BYTES].decode("utf-8", errors="replace")
                    preview = _parse_html_metadata(raw_html, current_url, url)
                    if preview is not None:
                        if preview.get("image_url") and not await _is_public_url(
                            preview["image_url"]
                        ):
                            preview["image_url"] = None
                        if preview.get("favicon_url") and not await _is_public_url(
                            preview["favicon_url"]
                        ):
                            preview["favicon_url"] = None
                        if (
                            not preview.get("title")
                            and not preview.get("description")
                            and not preview.get("image_url")
                        ):
                            preview = None
                    _store_cache(url, preview)
                    return dict(preview) if preview is not None else None
    except (httpx.HTTPError, ValueError):
        return None
    return None


async def unfurl_message_link_preview(message_id: uuid.UUID, url: str) -> None:
    """Background task: unfurl ``url`` and broadcast ``message.updated`` if still relevant."""
    preview = await fetch_link_preview(url)
    if preview is None:
        return

    from app.modules.messages.service import MessageService

    async with get_session_factory()() as session:
        msg = await session.get(ChatMessage, message_id)
        if msg is None or msg.deleted_at is not None or msg.shared_page_id is not None:
            return
        if extract_first_url(msg.body) != url:
            return

        msg.link_preview = preview
        flag_modified(msg, "link_preview")
        await session.commit()

        svc = MessageService(session)
        member_users = await svc._active_member_users(msg.conversation_id)
        if not member_users:
            return
        for member in member_users:
            hydrated = (await svc._hydrate_messages([msg], viewer=member))[0]
            await publish_to_users(
                [member.id],
                "message.updated",
                {
                    "conversation_id": str(msg.conversation_id),
                    "message": hydrated.model_dump(mode="json"),
                },
            )
