"""Unit tests for SSRF-safe URL extraction and OpenGraph link preview unfurling."""

from __future__ import annotations

import asyncio
import socket
import uuid
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest

from app.modules.messages import link_preview as lp


@pytest.fixture(autouse=True)
def _reset_cache():
    lp.clear_link_preview_cache()
    yield
    lp.clear_link_preview_cache()


def test_extract_first_url_and_helpers() -> None:
    assert lp.extract_first_url("") is None
    assert lp.extract_all_urls("") == []
    assert lp.extract_first_url("no links here") is None
    assert lp.extract_first_url("visit https://!") is None
    assert (
        lp.extract_first_url("Look at (https://en.wikipedia.org/wiki/Python_(lang))!")
        == "https://en.wikipedia.org/wiki/Python_(lang)"
    )
    assert lp.extract_first_url("Check https://example.com/a, then go") == "https://example.com/a"
    assert lp.extract_all_urls(
        "See https://a.example.com/1, http://b.example.com/2 and https://a.example.com/1! Ignore https://!"
    ) == ["https://a.example.com/1", "http://b.example.com/2"]

    assert lp._truncate(None, 10) is None
    assert lp._truncate("   \n ", 10) is None
    assert lp._truncate("hello   world", 20) == "hello world"
    assert lp._truncate("abcdefghij", 5) == "abcd…"

    assert lp._resolve_http_url(None, "https://example.com") is None
    assert lp._resolve_http_url("   ", "https://example.com") is None
    assert lp._resolve_http_url("javascript:alert(1)", "https://example.com") is None
    assert (
        lp._resolve_http_url("/og.png", "https://example.com/post") == "https://example.com/og.png"
    )


async def test_is_public_url_rejects_unsafe_targets(monkeypatch: pytest.MonkeyPatch) -> None:
    assert await lp._is_public_url("ftp://example.com/file") is False
    assert await lp._is_public_url("https://user:pass@example.com") is False
    assert await lp._is_public_url("https://") is False
    assert await lp._is_public_url("https://localhost/admin") is False
    assert await lp._is_public_url("https://db.internal/status") is False
    assert await lp._is_public_url("https://app.localhost/admin") is False
    assert await lp._is_public_url("https://1.0.0.10.in-addr.arpa") is False
    assert await lp._is_public_url("https://example.com:6379/keys") is False
    assert await lp._is_public_url("https://example.com:badport/x") is False

    loop = asyncio.get_running_loop()

    async def dns_fail(*_a, **_kw):
        raise OSError("nxdomain")

    monkeypatch.setattr(loop, "getaddrinfo", dns_fail)
    assert await lp._is_public_url("https://missing.example") is False
    assert await lp._is_public_url("https://\ud800.example") is False

    monkeypatch.setattr(loop, "getaddrinfo", AsyncMock(return_value=[]))
    assert await lp._is_public_url("https://empty.example") is False

    monkeypatch.setattr(
        loop,
        "getaddrinfo",
        AsyncMock(return_value=[(socket.AF_INET, socket.SOCK_STREAM, 0, "", ("not-an-ip", 0))]),
    )
    assert await lp._is_public_url("https://badip.example") is False

    monkeypatch.setattr(
        loop,
        "getaddrinfo",
        AsyncMock(
            return_value=[
                (socket.AF_INET6, socket.SOCK_STREAM, 0, "", ("::ffff:10.0.0.1", 0, 0, 0))
            ]
        ),
    )
    assert await lp._is_public_url("https://mapped.example") is False

    monkeypatch.setattr(
        loop,
        "getaddrinfo",
        AsyncMock(
            return_value=[
                (socket.AF_INET6, socket.SOCK_STREAM, 0, "", ("2606:4700:4700::1111", 443, 0, 0))
            ]
        ),
    )
    ipv6_target = await lp._resolve_public_target("https://ipv6.example/docs?v=1")
    assert ipv6_target == (
        "https://[2606:4700:4700::1111]/docs?v=1",
        "ipv6.example",
        "ipv6.example",
    )

    monkeypatch.setattr(
        loop,
        "getaddrinfo",
        AsyncMock(return_value=[(socket.AF_INET, socket.SOCK_STREAM, 0, "", ("93.184.216.34", 0))]),
    )
    assert await lp._is_public_url("https://example.com") is True
    assert await lp._resolve_public_target("https://example.com:443/path") == (
        "https://93.184.216.34:443/path",
        "example.com:443",
        "example.com",
    )


def test_cache_eviction_and_expiry(monkeypatch: pytest.MonkeyPatch) -> None:
    now = [100.0]
    monkeypatch.setattr(lp.time, "monotonic", lambda: now[0])

    lp._store_cache("https://a.example", {"url": "https://a.example", "title": "A"})
    assert lp.get_cached_link_preview("https://a.example") == {
        "url": "https://a.example",
        "title": "A",
    }

    now[0] = 2000.0  # past 15m TTL
    assert lp.get_cached_link_preview("https://a.example") is None

    for i in range(lp._CACHE_MAX_ENTRIES + 5):
        lp._store_cache(f"https://{i}.example", {"url": f"https://{i}.example", "title": str(i)})
    assert len(lp._PREVIEW_CACHE) == lp._CACHE_MAX_ENTRIES


def test_parse_html_metadata_variants() -> None:
    html = """
    <html>
      <head>
        <title>Fallback Title</title>
        <meta name="description" content="Meta desc" />
        <meta property="og:image" content="/cover.jpg" />
        <link rel="shortcut icon" href="/fav.ico" />
      </head>
    </html>
    """
    parsed = lp._parse_html_metadata(html, "https://www.example.com/a", "https://example.com/a")
    assert parsed is not None
    assert parsed["title"] == "Fallback Title"
    assert parsed["description"] == "Meta desc"
    assert parsed["image_url"] == "https://www.example.com/cover.jpg"
    assert parsed["favicon_url"] == "https://www.example.com/fav.ico"
    assert parsed["site_name"] == "example.com"

    # Empty metadata -> None
    assert (
        lp._parse_html_metadata(
            "<html><body>hi</body></html>", "https://example.com", "https://example.com"
        )
        is None
    )


async def test_fetch_link_preview_flows(monkeypatch: pytest.MonkeyPatch) -> None:
    # Private URL -> None & cached
    monkeypatch.setattr(lp, "_resolve_public_target", AsyncMock(return_value=None))
    assert await lp.fetch_link_preview("http://127.0.0.1/secret") is None
    assert await lp.fetch_link_preview("http://127.0.0.1/secret") is None  # cache hit
    lp.clear_link_preview_cache()

    recorded_streams: list[tuple[str, dict[str, str] | None, dict[str, object] | None]] = []

    class FakeResponse:
        def __init__(self, status: int, headers: dict[str, str], chunks: list[bytes]) -> None:
            self.status_code = status
            self.headers = httpx.Headers(headers)
            self._chunks = chunks

        async def aiter_bytes(self):
            for c in self._chunks:
                yield c

    class FakeClient:
        def __init__(self, responses: list[FakeResponse | Exception], **_kw) -> None:
            self._responses = responses
            self._idx = 0

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_a):
            return None

        @asynccontextmanager
        async def stream(self, _method: str, url: str, **kw):
            recorded_streams.append((url, kw.get("headers"), kw.get("extensions")))
            item = self._responses[self._idx]
            self._idx += 1
            if isinstance(item, Exception):
                raise item
            yield item

    # 1. Redirect missing Location -> None
    monkeypatch.setattr(
        lp,
        "_resolve_public_target",
        AsyncMock(return_value=("https://93.184.216.34/", "r1.example", "r1.example")),
    )
    monkeypatch.setattr(
        lp.httpx,
        "AsyncClient",
        lambda **kw: FakeClient([FakeResponse(302, {}, [])]),
    )
    assert await lp.fetch_link_preview("https://r1.example") is None
    assert recorded_streams[0] == (
        "https://93.184.216.34/",
        {"Host": "r1.example"},
        {"sni_hostname": "r1.example"},
    )

    # 2. Redirect to private IP -> blocked & cached
    monkeypatch.setattr(
        lp,
        "_resolve_public_target",
        AsyncMock(
            side_effect=[
                ("https://93.184.216.34/", "r2.example", "r2.example"),
                None,
            ]
        ),
    )
    monkeypatch.setattr(
        lp.httpx,
        "AsyncClient",
        lambda **kw: FakeClient([FakeResponse(301, {"location": "http://127.0.0.1/x"}, [])]),
    )
    assert await lp.fetch_link_preview("https://r2.example") is None

    # 3. Too many redirects -> None
    monkeypatch.setattr(
        lp,
        "_resolve_public_target",
        AsyncMock(return_value=("https://93.184.216.34/next", "r3.example", "r3.example")),
    )
    monkeypatch.setattr(
        lp.httpx,
        "AsyncClient",
        lambda **kw: FakeClient(
            [FakeResponse(302, {"location": "/next"}, []) for _ in range(lp._MAX_REDIRECTS + 1)]
        ),
    )
    assert await lp.fetch_link_preview("https://r3.example") is None

    # 4. 404 error -> None
    monkeypatch.setattr(
        lp.httpx,
        "AsyncClient",
        lambda **kw: FakeClient([FakeResponse(404, {"content-type": "text/html"}, [])]),
    )
    assert await lp.fetch_link_preview("https://r4.example") is None

    # 5. Non-HTML content-type -> None
    monkeypatch.setattr(
        lp.httpx,
        "AsyncClient",
        lambda **kw: FakeClient([FakeResponse(200, {"content-type": "application/pdf"}, [])]),
    )
    assert await lp.fetch_link_preview("https://r5.example") is None

    # 6. Redirect -> valid HTML truncated past _MAX_HTML_BYTES + private asset URL stripping
    og_head = (
        b'<meta property="og:title" content="Big Page" />'
        b'<meta property="og:site_name" content="BigSite" />'
        b'<meta property="og:image" content="http://127.0.0.1/secret.png" />'
        b'<link rel="icon" href="http://127.0.0.1/fav.ico" />'
    )
    monkeypatch.setattr(
        lp,
        "_resolve_public_target",
        AsyncMock(return_value=("https://93.184.216.34/", "cdn.example", "cdn.example")),
    )
    monkeypatch.setattr(lp, "_is_public_url", AsyncMock(return_value=False))
    monkeypatch.setattr(
        lp.httpx,
        "AsyncClient",
        lambda **kw: FakeClient(
            [
                FakeResponse(302, {"location": "https://cdn.example/final"}, []),
                FakeResponse(
                    200,
                    {"content-type": "text/html; charset=utf-8"},
                    [og_head, b"x" * lp._MAX_HTML_BYTES],
                ),
            ]
        ),
    )
    res = await lp.fetch_link_preview("https://r6.example")
    assert res == {
        "url": "https://r6.example",
        "title": "Big Page",
        "description": None,
        "image_url": None,
        "site_name": "BigSite",
        "favicon_url": None,
    }

    # 6b. Page whose ONLY metadata was a private og:image collapses to None
    img_only_html = b'<meta property="og:image" content="http://10.0.0.1/leak.png" />'
    monkeypatch.setattr(
        lp.httpx,
        "AsyncClient",
        lambda **kw: FakeClient(
            [FakeResponse(200, {"content-type": "text/html"}, [img_only_html])]
        ),
    )
    assert await lp.fetch_link_preview("https://r6b.example") is None

    # 7. Network error -> None
    monkeypatch.setattr(
        lp.httpx,
        "AsyncClient",
        lambda **kw: FakeClient([httpx.ConnectError("boom")]),
    )
    assert await lp.fetch_link_preview("https://r7.example") is None


async def test_unfurl_message_link_preview_guards_and_broadcast(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    msg_id = uuid.uuid4()
    conv_id = uuid.uuid4()

    # No preview returned
    monkeypatch.setattr(lp, "fetch_link_preview", AsyncMock(return_value=None))
    await lp.unfurl_message_link_preview(msg_id, "https://example.com")

    sample_preview = {"url": "https://example.com", "title": "Hello"}
    monkeypatch.setattr(lp, "fetch_link_preview", AsyncMock(return_value=sample_preview))

    class FakeSession:
        def __init__(self, msg_obj) -> None:
            self._msg = msg_obj
            self.committed = False

        async def get(self, _model, _id):
            return self._msg

        async def commit(self):
            self.committed = True

    def factory_for(sess):
        @asynccontextmanager
        async def _ctx():
            yield sess

        return lambda: _ctx

    # Missing message
    s1 = FakeSession(None)
    monkeypatch.setattr(lp, "get_session_factory", factory_for(s1))
    await lp.unfurl_message_link_preview(msg_id, "https://example.com")

    # Mismatched body URL
    s2 = FakeSession(
        SimpleNamespace(
            id=msg_id,
            conversation_id=conv_id,
            deleted_at=None,
            shared_page_id=None,
            body="edited away",
            link_preview=None,
        )
    )
    monkeypatch.setattr(lp, "get_session_factory", factory_for(s2))
    await lp.unfurl_message_link_preview(msg_id, "https://example.com")

    # Empty active members
    from app.modules.messages import service as msg_svc_mod

    s3 = FakeSession(
        SimpleNamespace(
            id=msg_id,
            conversation_id=conv_id,
            deleted_at=None,
            shared_page_id=None,
            body="check https://example.com",
            link_preview=None,
        )
    )
    monkeypatch.setattr(lp, "get_session_factory", factory_for(s3))
    monkeypatch.setattr(lp, "flag_modified", lambda *_a: None)
    monkeypatch.setattr(
        msg_svc_mod.MessageService, "_active_member_users", AsyncMock(return_value=[])
    )
    await lp.unfurl_message_link_preview(msg_id, "https://example.com")
    assert s3.committed is True

    # Happy broadcast to member
    member = SimpleNamespace(id=uuid.uuid4())
    hydrated = SimpleNamespace(model_dump=lambda **_kw: {"id": str(msg_id)})
    monkeypatch.setattr(
        msg_svc_mod.MessageService, "_active_member_users", AsyncMock(return_value=[member])
    )
    monkeypatch.setattr(
        msg_svc_mod.MessageService, "_hydrate_messages", AsyncMock(return_value=[hydrated])
    )
    pub = AsyncMock()
    monkeypatch.setattr(lp, "publish_to_users", pub)
    s4 = FakeSession(
        SimpleNamespace(
            id=msg_id,
            conversation_id=conv_id,
            deleted_at=None,
            shared_page_id=None,
            body="check https://example.com",
            link_preview=None,
        )
    )
    monkeypatch.setattr(lp, "get_session_factory", factory_for(s4))
    await lp.unfurl_message_link_preview(msg_id, "https://example.com")
    pub.assert_awaited_once()


def test_metadata_passes_over_empty_tags_and_links_that_are_no_icon() -> None:
    preview = lp._parse_html_metadata(
        '<meta property="og:title" content=" "><meta name="twitter:title" content="Real title">'
        '<link rel="stylesheet" href="/style.css"><link rel="icon" href=" ">'
        '<link rel="icon" href="/real.ico">',
        "https://site.example/page",
        "https://site.example/page",
    )

    assert preview is not None
    assert preview["title"] == "Real title"
    assert preview["favicon_url"] == "https://site.example/real.ico"


@pytest.mark.asyncio
async def test_the_first_of_several_public_addresses_is_the_one_connected_to(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    addresses = [
        (socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, 443))
        for ip in ("93.184.216.34", "93.184.216.35")
    ]
    monkeypatch.setattr(
        asyncio.get_running_loop(), "getaddrinfo", AsyncMock(return_value=addresses)
    )

    target = await lp._resolve_public_target("https://site.example/page")

    assert target is not None
    assert target[0] == "https://93.184.216.34/page"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("html", "title"), [("<p>nothing about itself</p>", None), ("<title>Plain</title>", "Plain")]
)
async def test_a_page_needs_a_title_to_be_previewed_but_no_picture(
    monkeypatch: pytest.MonkeyPatch, html: str, title: str | None
) -> None:
    requests: list[str] = []

    def answer(request: httpx.Request) -> httpx.Response:
        requests.append(str(request.url))
        return httpx.Response(200, headers={"content-type": "text/html"}, content=html.encode())

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        lp.httpx, "AsyncClient", lambda **_kw: real_client(transport=httpx.MockTransport(answer))
    )
    monkeypatch.setattr(
        lp,
        "_resolve_public_target",
        AsyncMock(return_value=("https://93.184.216.34/", "site.example", "site.example")),
    )

    preview = await lp.fetch_link_preview("https://site.example/")
    again = await lp.fetch_link_preview("https://site.example/")

    assert preview == again and len(requests) == 1  # remembered either way
    assert (preview and preview["title"]) == title
    if preview:
        assert preview["image_url"] is None
