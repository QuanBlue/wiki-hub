"""NAS endpoints a player and the share dialog rely on: seeking, converted video,
subtitle tracks, and managing connections and shares - with a fake NAS and fake ffmpeg.

Requires ``WIKIHUB_TEST_DATABASE_URL``; skipped otherwise.
"""

from __future__ import annotations

from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any

import pytest
import pytest_asyncio
from httpx import AsyncClient, Response

from app.api.v1 import nas as nas_api
from app.models.user import User
from app.modules.nas.client import NasError, NasTarget
from tests.api.test_nas_api import _auth, fake_nas
from tests.integration.test_nas_sharing import FakeNas
from tests.unit.test_nas_media import FakeProcess, FakeTools, install_fake_tools, probe_json

__all__ = ["fake_nas"]  # the fake NAS fixture

pytestmark = pytest.mark.integration

_SRT = b"1\n00:00:01,000 --> 00:00:03,500\nHello NAS\n"
_VTT = "WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.500\nHello NAS\n"
_EMBEDDED = b"WEBVTT\n\n00:01.000 --> 00:02.000\nEmbedded\n"
_TRACKS = (
    b'{"streams": [{"index": 1, "codec_type": "audio", "codec_name": "aac"},'
    b' {"index": 2, "codec_type": "subtitle", "codec_name": "subrip"}]}'
)


class Office:
    """An administrator with a connected NAS, and calls made as them."""

    def __init__(self, client: AsyncClient, headers: dict[str, str], connection_id: str) -> None:
        self.client = client
        self.headers = headers
        self.connection_id = connection_id
        self.connection = f"/api/v1/nas/connections/{connection_id}"

    async def share(self, user: User, path: str, permission: str = "view") -> dict[str, Any]:
        response = await self.client.post(
            "/api/v1/nas/shares",
            json={
                "connection_id": self.connection_id,
                "path": path,
                "permission": permission,
                "recipients": [{"kind": "user", "id": str(user.id)}],
            },
            headers=self.headers,
        )
        assert response.status_code == 200, response.text
        return response.json()["item"]

    async def link(self, path: str, kind: str) -> tuple[str, str]:
        response = await self.client.post(
            "/api/v1/nas/links",
            json={"connection_id": self.connection_id, "path": path, "kind": kind},
            headers=self.headers,
        )
        assert response.status_code == 201, response.text
        body = response.json()
        return body["id"], body["grants"][-1]["link_path"].rsplit("/", 1)[-1]

    async def content(
        self, path: str, *, range_header: str | None = None, **params: Any
    ) -> Response:
        headers = {**self.headers, **({"Range": range_header} if range_header else {})}
        return await self.client.get(
            f"{self.connection}/content", params={"path": path, **params}, headers=headers
        )


@pytest_asyncio.fixture
async def office(
    client: AsyncClient, api_access_token: str, fake_nas: FakeNas
) -> AsyncIterator[Office]:
    headers = _auth(api_access_token)
    settings = "/api/v1/admin/nas/settings"
    saved = await client.put(
        settings, json={"enabled": True, "allowed_hosts": ["10.0.0.0/8"]}, headers=headers
    )
    assert saved.status_code == 200, saved.text
    created = await client.post(
        "/api/v1/nas/connections",
        json={
            "name": "Office NAS",
            "host": "10.1.2.3",
            "share_name": "Data",
            "username": "me",
            "password": "nas-secret",
        },
        headers=headers,
    )
    assert created.status_code == 201, created.text
    try:
        yield Office(client, headers, created.json()["id"])
    finally:
        await client.put(settings, json={"enabled": False, "allowed_hosts": []}, headers=headers)


@pytest.fixture
def tools(monkeypatch: pytest.MonkeyPatch) -> FakeTools:
    fake = install_fake_tools(monkeypatch)
    fake.make["ffprobe"] = lambda: FakeProcess(_TRACKS)
    fake.make["ffmpeg"] = lambda: FakeProcess(_EMBEDDED)
    return fake


class TestStreaming:
    @pytest.fixture(autouse=True)
    def _no_ffmpeg(self, tools: FakeTools) -> None:
        tools.installed = set()

    async def test_a_player_seeking_without_an_end_gets_a_bounded_window(
        self, office: Office, fake_nas: FakeNas, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(nas_api, "_OPEN_RANGE_WINDOW", 4)
        fake_nas.files["Videos/clip.mp4"] = b"0123456789"
        for asked, body, sent in (
            ("bytes=2-", b"2345", "bytes 2-5/10"),
            ("bytes=8-", b"89", "bytes 8-9/10"),
            ("bytes=2-8", b"2345678", "bytes 2-8/10"),
        ):
            response = await office.content("Videos/clip.mp4", range_header=asked)
            assert response.status_code == 206
            assert (response.content, response.headers["content-range"]) == (body, sent)
            assert response.headers["content-length"] == str(len(body))

    async def test_a_range_past_the_end(self, office: Office) -> None:
        response = await office.content("Reports/notes.txt", range_header="bytes=500-")
        assert response.status_code == 416
        assert response.headers["content-range"] == "bytes */18"

    async def test_an_empty_file(self, office: Office, fake_nas: FakeNas) -> None:
        fake_nas.files["Reports/empty.txt"] = b""
        response = await office.content("Reports/empty.txt")
        assert (response.status_code, response.content) == (200, b"")
        assert response.headers["content-length"] == "0"

    async def test_a_nas_that_drops_out(
        self, office: Office, fake_nas: FakeNas, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        delivered: list[bytes] = []

        async def read(
            target: NasTarget, path: str, start: int = 0, end: int | None = None
        ) -> AsyncIterator[bytes]:
            for chunk in delivered:
                yield chunk
            raise NasError("unreachable", "The NAS could not be reached.")

        monkeypatch.setattr(fake_nas, "read", read)
        # Before the first byte there is still time for a proper error ...
        failed = await office.content("Reports/notes.txt")
        assert failed.status_code == 400
        assert failed.json()["error"]["code"] == "nas_unreachable"
        # ... afterwards the body can only end short of its announced length.
        delivered.extend([b"hello ", b"from"])
        cut = await office.content("Reports/notes.txt")
        assert (cut.status_code, cut.content) == (200, b"hello from")
        assert cut.headers["content-length"] == "18"


class TestConvertedVideo:
    @pytest.mark.parametrize(
        ("name", "codec", "compat", "converted"),
        [
            ("clip.avi", "h264", False, True),
            ("clip.mkv", "hevc", False, True),
            ("clip.mkv", "h264", False, False),
            ("clip.mp4", "h264", True, True),
            ("clip.mp4", "h264", False, False),
        ],
    )
    async def test_only_what_the_browser_cannot_play(
        self,
        office: Office,
        fake_nas: FakeNas,
        tools: FakeTools,
        name: str,
        codec: str,
        compat: bool,
        converted: bool,
    ) -> None:
        fake_nas.files[f"Videos/{name}"] = b"original"
        tools.make["ffprobe"] = lambda: FakeProcess(probe_json(codec, "aac"))
        tools.make["ffmpeg"] = lambda: FakeProcess(b"converted")
        played = await office.content(f"Videos/{name}", compat=compat)
        assert played.status_code == 200
        assert played.content == (b"converted" if converted else b"original")
        assert played.headers["accept-ranges"] == ("none" if converted else "bytes")

        # A download is always the file exactly as it is on the NAS.
        saved = await office.content(f"Videos/{name}", compat=compat, download=True)
        assert saved.content == b"original"


class TestMediaTracks:
    @pytest.fixture(autouse=True)
    def _videos(self, fake_nas: FakeNas, tools: FakeTools) -> None:
        fake_nas.files["Videos/movie.mkv"] = b"mkv"
        fake_nas.files["Videos/movie.srt"] = _SRT

    async def _check(
        self,
        get: Callable[..., Awaitable[Response]],
        base: str,
        params: dict[str, str],
        *,
        siblings: bool,
    ) -> None:
        """The listed tracks, each of whose addresses must work as given."""
        response = await get(f"{base}/media-tracks", params=params)
        assert response.status_code == 200, response.text
        tracks = response.json()
        assert [t["id"] for t in tracks["audio"]] == ["embedded:1"]
        expected = {"embedded:2": _EMBEDDED.decode()}
        if siblings:
            expected["file:movie.srt"] = _VTT
        assert {t["id"] for t in tracks["subtitles"]} == set(expected)
        for track in tracks["subtitles"]:
            subtitle = await get(track["src"])
            assert subtitle.status_code == 200, subtitle.text
            assert subtitle.text == expected[track["id"]]
            assert subtitle.headers["content-type"] == "text/vtt; charset=utf-8"
            assert subtitle.headers["x-content-type-options"] == "nosniff"

        neighbour = await get(f"{base}/subtitle-track", params={**params, "file": "movie.srt"})
        assert neighbour.status_code == (200 if siblings else 404)
        neither = await get(f"{base}/subtitle-track", params=params)
        assert neither.status_code == 400

    async def test_on_my_own_nas(self, office: Office) -> None:
        async def get(url: str, params: dict[str, str] | None = None) -> Response:
            return await office.client.get(url, params=params, headers=office.headers)

        await self._check(get, office.connection, {"path": "Videos/movie.mkv"}, siblings=True)

    async def test_shared_with_a_person(
        self, office: Office, api_member_user: User, api_member_access_token: str
    ) -> None:
        async def get(url: str, params: dict[str, str] | None = None) -> Response:
            return await office.client.get(
                url, params=params, headers=_auth(api_member_access_token)
            )

        file = await office.share(api_member_user, "Videos/movie.mkv")
        await self._check(get, f"/api/v1/nas/items/{file['id']}", {}, siblings=False)
        folder = await office.share(api_member_user, "Videos")
        await self._check(
            get, f"/api/v1/nas/items/{folder['id']}", {"path": "movie.mkv"}, siblings=True
        )

    async def test_through_an_organisation_link(
        self, office: Office, api_member_access_token: str
    ) -> None:
        async def get(url: str, params: dict[str, str] | None = None) -> Response:
            return await office.client.get(
                url, params=params, headers=_auth(api_member_access_token)
            )

        item_id, token = await office.link("Videos", "organization")
        opened = await get(f"/api/v1/nas/links/{token}", {"path": "movie.mkv"})
        assert opened.status_code == 200
        assert opened.json()["entry"]["name"] == "movie.mkv"
        base = f"/api/v1/nas/items/{item_id}"
        assert (await get(f"{base}/media-tracks", {"path": "movie.mkv"})).status_code == 404
        await self._check(get, base, {"path": "movie.mkv", "link": token}, siblings=True)

    async def test_through_a_public_link(self, office: Office) -> None:
        async def get(url: str, params: dict[str, str] | None = None) -> Response:
            return await office.client.get(url, params=params)

        _, token = await office.link("Videos", "public")
        base = f"/api/v1/public/nas/{token}"
        assert (await get(f"{base}/media-tracks", {"path": "movie.mkv"})).status_code == 401
        key = (await get(base)).json()["access_key"]
        await self._check(get, base, {"path": "movie.mkv", "key": key}, siblings=True)


async def test_managing_a_connection_and_its_shares(
    office: Office, api_member_user: User, api_member_access_token: str, fake_nas: FakeNas
) -> None:
    client, owner, member = office.client, office.headers, _auth(api_member_access_token)

    current = await client.get("/api/v1/admin/nas/settings", headers=owner)
    assert current.json()["enabled"] is True
    assert (await client.get("/api/v1/admin/nas/settings", headers=member)).status_code == 403

    typo = await client.patch(office.connection, json={"password": "typo"}, headers=owner)
    assert (typo.status_code, typo.json()["error"]["code"]) == (400, "nas_auth_failed")
    assert (await client.post(f"{office.connection}/check", headers=owner)).json()["ok"] is True
    fake_nas.down = True
    offline = (await client.post(f"{office.connection}/check", headers=owner)).json()
    assert (offline["ok"], offline["code"]) == (False, "nas_unreachable")
    fake_nas.down = False

    found = await client.get(
        "/api/v1/nas/share-candidates", params={"q": api_member_user.username}, headers=owner
    )
    assert [c["id"] for c in found.json()] == [str(api_member_user.id)]

    lookup = {"connection_id": office.connection_id, "path": "Reports/q3.pdf"}
    before = await client.get("/api/v1/nas/items/lookup", params=lookup, headers=owner)
    assert (before.status_code, before.json()) == (200, None)
    item = await office.share(api_member_user, "Reports/q3.pdf", permission="download")
    after = await client.get("/api/v1/nas/items/lookup", params=lookup, headers=owner)
    assert after.json()["id"] == item["id"]
    by_me = (await client.get("/api/v1/nas/shared-by-me", headers=owner)).json()
    assert [row["id"] for row in by_me] == [item["id"]]

    async def with_me() -> list[tuple[str, str]]:
        rows = (await client.get("/api/v1/nas/shared-with-me", headers=member)).json()
        return [(row["id"], row["permission"]) for row in rows]

    assert await with_me() == [(item["id"], "download")]
    access = f"/api/v1/nas/items/{item['id']}/access"
    assert (await client.get(access, headers=member)).status_code == 403
    (grant,) = (await client.get(access, headers=owner)).json()["grants"]
    grant_url = f"/api/v1/nas/grants/{grant['id']}"
    limited = await client.patch(grant_url, json={"permission": "view"}, headers=owner)
    assert limited.json()["grants"][0]["permission"] == "view"
    assert await with_me() == [(item["id"], "view")]
    opened = await client.get(f"/api/v1/nas/items/{item['id']}", headers=member)
    assert (opened.status_code, opened.json()["permission"]) == (200, "view")

    revoked = await client.delete(grant_url, headers=owner)
    assert (revoked.status_code, revoked.json()["grants"]) == (200, [])
    assert await with_me() == []

    await office.share(api_member_user, "Reports/q3.pdf")
    assert (await client.delete(access, headers=owner)).status_code == 204
    assert (await client.get(f"/api/v1/nas/items/{item['id']}", headers=member)).status_code == 404

    assert (await client.delete(office.connection, headers=owner)).status_code == 204
    assert (await client.get("/api/v1/nas/connections", headers=owner)).json() == []
