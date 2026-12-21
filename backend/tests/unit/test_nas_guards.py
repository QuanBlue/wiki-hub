"""The NAS feature's guards: paths that cannot escape, hosts that cannot be probed,
files that cannot run script, and SMB sessions that cannot be borrowed."""

from __future__ import annotations

import pytest

from app.core.exceptions import ValidationError
from app.modules.nas import client as nas_client
from app.modules.nas.content import (
    content_disposition,
    is_matroska,
    is_previewable,
    needs_browser_remux,
    response_type,
    security_headers,
)
from app.modules.nas.hosts import build_allowlist, parse_entry, resolve_allowed, validate_host
from app.modules.nas.paths import join, normalize, unc_path, validate_share_name


class TestPaths:
    def test_normalises_separators_and_dots(self) -> None:
        assert normalize("\\Reports//2026/./q3.pdf/") == "Reports/2026/q3.pdf"
        assert normalize("") == ""
        assert normalize(None) == ""

    @pytest.mark.parametrize(
        "path",
        [
            "../etc/passwd",
            "Reports/../../x",
            "a/..",
            "report.txt:hidden",  # NTFS alternate data stream
            "bad\x00name",
            "tab\tname",
            "trailing. ",
            "what?",
        ],
    )
    def test_rejects_escapes_and_illegal_names(self, path: str) -> None:
        with pytest.raises(ValidationError):
            normalize(path)

    def test_join_stays_inside(self) -> None:
        assert join("Reports", "2026/q3.pdf") == "Reports/2026/q3.pdf"
        with pytest.raises(ValidationError):
            join("Reports", "../Photos")

    def test_unc_path(self) -> None:
        assert unc_path("10.0.0.5", "Data", "", "a/b.txt") == "\\\\10.0.0.5\\Data\\a\\b.txt"
        assert unc_path("10.0.0.5", "Data", "Team", "") == "\\\\10.0.0.5\\Data\\Team"

    def test_share_names(self) -> None:
        assert validate_share_name(" /Public/ ") == "Public"
        for bad in ("IPC$", "a/b", "", "x:y"):
            with pytest.raises(ValidationError):
                validate_share_name(bad)


class TestHosts:
    def test_allowlist_entries_are_canonical(self) -> None:
        assert parse_entry("192.168.1.7/24") == "192.168.1.0/24"
        assert parse_entry(" NAS.Corp.LAN ") == "nas.corp.lan"
        assert parse_entry("*.corp.lan") == "*.corp.lan"
        for bad in ("0.0.0.0/0", "http://nas", "nas:445", "*"):
            with pytest.raises(ValidationError):
                parse_entry(bad)

    def test_host_syntax(self) -> None:
        assert validate_host("NAS.local.") == "nas.local"
        assert validate_host("[fd00::5]") == "fd00::5"
        for bad in ("smb://nas", "nas/share", "nas:445", ""):
            with pytest.raises(ValidationError):
                validate_host(bad)

    def test_wildcard_matches_subdomains_only(self) -> None:
        allow = build_allowlist(["*.corp.lan"])
        assert allow.allows_name("nas1.corp.lan")
        assert not allow.allows_name("corp.lan")
        assert not allow.allows_name("evilcorp.lan")

    async def test_empty_allowlist_reaches_nothing(self) -> None:
        with pytest.raises(ValidationError) as caught:
            await resolve_allowed("10.0.0.5", build_allowlist([]))
        assert caught.value.code == "nas_host_not_allowed"

    async def test_address_must_be_listed(self) -> None:
        allow = build_allowlist(["10.0.0.0/24"])
        assert await resolve_allowed("10.0.0.5", allow) == "10.0.0.5"
        with pytest.raises(ValidationError):
            await resolve_allowed("10.0.1.5", allow)

    @pytest.mark.parametrize("host", ["127.0.0.1", "169.254.169.254", "0.0.0.0", "::1"])
    async def test_never_the_server_itself_or_metadata(self, host: str) -> None:
        # Even an administrator who lists these ranges cannot open them up.
        allow = build_allowlist(["127.0.0.0/8", "169.254.0.0/16", "0.0.0.0/8", "::1/128"])
        with pytest.raises(ValidationError):
            await resolve_allowed(host, allow)

    async def test_allowed_name_resolving_to_loopback_is_refused(self) -> None:
        with pytest.raises(ValidationError):
            await resolve_allowed("localhost", build_allowlist(["localhost"]))


class TestContent:
    @pytest.mark.parametrize("name", ["a.html", "a.htm", "a.svg", "a.js", "a.exe", "a.docx"])
    def test_active_or_unknown_types_are_never_inline(self, name: str) -> None:
        assert not is_previewable(name)
        assert response_type(name, inline=False) == "application/octet-stream"

    @pytest.mark.parametrize("name", ["a.png", "a.pdf", "a.mp4", "a.mkv", "a.avi", "a.mp3", "a.txt", "a.csv"])
    def test_safe_types_preview(self, name: str) -> None:
        assert is_previewable(name)

    def test_non_native_video_containers_request_remux(self) -> None:
        for name in ("clip.avi", "clip.ts", "clip.wmv"):
            assert needs_browser_remux(name)
        assert is_matroska("clip.mkv")
        assert response_type("clip.mkv", inline=True) == "video/webm"
        for name in ("clip.mp4", "clip.webm", "clip.mov", "clip.mkv", "photo.jpg"):
            assert not needs_browser_remux(name)

    def test_text_is_served_as_plain_text(self) -> None:
        assert response_type("data.json", inline=True) == "text/plain; charset=utf-8"

    def test_disposition_is_header_safe(self) -> None:
        header = content_disposition('evil"\r\nX-Injected: 1.pdf', inline=True)
        assert "\r" not in header and "\n" not in header
        assert header.startswith("inline;")


class TestSessionIsolation:
    """smbclient reuses sessions by *username*; our pools must be per credential."""

    def _target(self, password: str, key: str = "conn-1") -> nas_client.NasTarget:
        return nas_client.NasTarget(
            key=key,
            server="10.0.0.5",
            port=445,
            share="Data",
            base_path="",
            username="admin",
            password=password,
        )

    def test_different_password_gets_a_different_pool(self) -> None:
        pool = nas_client._Pool()
        right = pool.cache_for(self._target("right"))
        right["sentinel"] = object()
        wrong = pool.cache_for(self._target("wrong", key="conn-2"))
        assert wrong is not right
        assert "sentinel" not in wrong

    def test_changed_password_drops_the_old_pool(self) -> None:
        pool = nas_client._Pool()
        first = pool.cache_for(self._target("one"))
        second = pool.cache_for(self._target("two"))
        assert first is not second
        assert self._target("one").fingerprint() not in pool._caches


def test_only_inline_pdf_may_be_framed_and_only_by_wikihub() -> None:
    """The viewer iframes a PDF; nothing else a NAS serves may be framed at all."""
    pdf = security_headers("report.pdf", inline=True)
    assert pdf["X-Frame-Options"] == "SAMEORIGIN"
    assert "frame-ancestors 'self'" in pdf["Content-Security-Policy"]
    assert "sandbox" not in pdf["Content-Security-Policy"]

    for name, inline in (("report.pdf", False), ("page.html", True), ("cat.jpg", True)):
        headers = security_headers(name, inline=inline)
        assert headers["X-Frame-Options"] == "DENY"
        assert "frame-ancestors 'none'" in headers["Content-Security-Policy"]
        assert "sandbox" in headers["Content-Security-Policy"]


class _MemoryNas:
    def __init__(self, files: dict[str, bytes]) -> None:
        self.files = files

    async def check(self, target: nas_client.NasTarget) -> None:
        return None

    async def list_dir(self, target: nas_client.NasTarget, path: str) -> nas_client.NasListing:
        prefix = f"{path}/" if path else ""
        entries = []
        for key, data in self.files.items():
            if not key.startswith(prefix):
                continue
            rest = key[len(prefix) :]
            if "/" in rest:
                continue
            entries.append(
                nas_client.NasEntry(
                    name=rest, path=key, is_dir=False, size=len(data), modified_at=None
                )
            )
        return nas_client.NasListing(entries=entries, truncated=False)

    async def stat(self, target: nas_client.NasTarget, path: str) -> nas_client.NasEntry:
        data = self.files[path]
        name = path.rsplit("/", 1)[-1]
        return nas_client.NasEntry(
            name=name, path=path, is_dir=False, size=len(data), modified_at=None
        )

    async def read(
        self, target: nas_client.NasTarget, path: str, start: int = 0, end: int | None = None
    ):
        for chunk in nas_client.iter_bytes(self.files[path], start, end):
            yield chunk


class TestNasSubtitles:
    async def test_lists_and_converts_sibling_srt_and_rejects_traversal(self) -> None:
        from app.core.exceptions import BadRequestError
        from app.modules.nas.subtitles import list_nas_media_tracks, read_sibling_subtitle

        srt = b"1\n00:00:01,000 --> 00:00:03,500\nHello NAS\n"
        backend = _MemoryNas(
            {
                "Videos/movie.mkv": b"not-a-real-mkv",
                "Videos/movie.vi.srt": srt,
                "Videos/other.vtt": b"WEBVTT\n\n00:00.000 --> 00:01.000\nHi\n",
                "Videos/readme.txt": b"ignore",
            }
        )
        target = nas_client.NasTarget(
            key="sub-test",
            server="10.0.0.5",
            port=445,
            share="Data",
            base_path="",
            username="u",
            password="p",
        )
        entry = await backend.stat(target, "Videos/movie.mkv")

        tracks = await list_nas_media_tracks(
            backend,
            target,
            entry,
            allow_siblings=True,
            subtitle_url_for=lambda extra: f"/sub?{next(iter(extra.items()))[0]}={next(iter(extra.items()))[1]}",
        )
        assert [t.label for t in tracks.subtitles] == ["movie.vi.srt", "other.vtt"]
        assert tracks.subtitles[0].src == "/sub?file=movie.vi.srt"

        # Single-file shares must not list sibling files.
        single_tracks = await list_nas_media_tracks(
            backend,
            target,
            entry,
            allow_siblings=False,
            subtitle_url_for=lambda extra: "/sub",
        )
        assert single_tracks.subtitles == []

        vtt = await read_sibling_subtitle(backend, target, entry, "movie.vi.srt")
        assert vtt.startswith(b"WEBVTT\n\n")
        assert b"00:00:01.000 --> 00:00:03.500" in vtt

        with pytest.raises(BadRequestError):
            await read_sibling_subtitle(backend, target, entry, "../secret.srt")

    async def test_probes_and_extracts_embedded_mkv_subtitle(self, tmp_path) -> None:
        import asyncio
        import shutil

        from app.modules.nas.subtitles import extract_nas_embedded_subtitle, list_nas_media_tracks

        if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
            pytest.skip("ffmpeg/ffprobe not installed")

        srt = tmp_path / "vi.srt"
        srt.write_text("1\n00:00:00,200 --> 00:00:01,400\nPhụ đề tiếng Việt\n", encoding="utf-8")
        mkv = tmp_path / "clip.mkv"
        proc = await asyncio.create_subprocess_exec(
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc=duration=2:size=320x240:rate=24",
            "-i",
            str(srt),
            "-c:v",
            "libx264",
            "-c:s",
            "subrip",
            "-metadata:s:s:0",
            "language=vie",
            "-metadata:s:s:0",
            "title=Vietnamese",
            "-f",
            "matroska",
            str(mkv),
        )
        assert await proc.wait() == 0
        backend = _MemoryNas({"clip.mkv": mkv.read_bytes()})
        target = nas_client.NasTarget(
            key="emb-test",
            server="10.0.0.5",
            port=445,
            share="Data",
            base_path="",
            username="u",
            password="p",
        )
        entry = await backend.stat(target, "clip.mkv")

        tracks = await list_nas_media_tracks(
            backend,
            target,
            entry,
            allow_siblings=False,
            subtitle_url_for=lambda extra: f"/sub?stream={extra['stream']}",
        )
        assert len(tracks.subtitles) == 1
        assert tracks.subtitles[0].label == "Vietnamese (vie)"
        assert tracks.subtitles[0].src == "/sub?stream=1"

        vtt = await extract_nas_embedded_subtitle(backend, target, entry, 1)
        assert vtt.startswith(b"WEBVTT")
        assert "Phụ đề tiếng Việt".encode() in vtt
