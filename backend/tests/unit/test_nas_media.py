"""NAS videos: when ffmpeg is needed, what it is asked to do, and what a viewer gets
when it (or the NAS) fails. ffmpeg and ffprobe are fakes - neither is required."""

from __future__ import annotations

import asyncio
import json
import shutil
from collections import OrderedDict
from collections.abc import AsyncIterator, Callable, Coroutine
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi import Response

from app.core.exceptions import BadRequestError, NotFoundError, ServiceUnavailableError
from app.modules.nas import subtitles, transcode
from app.modules.nas.client import NasEntry, NasError, NasListing, NasTarget, iter_bytes

_MTIME = datetime(2026, 12, 1, tzinfo=UTC)
_TARGET = NasTarget(
    key="conn-1",
    server="10.0.0.5",
    port=445,
    share="Data",
    base_path="",
    username="u",
    password="p",
)
_VTT = b"WEBVTT\n\n00:01.000 --> 00:02.000\nHi\n"


class FakeProcess:
    """An ffmpeg/ffprobe that answers once its input ends, like the real ones on a pipe."""

    def __init__(
        self,
        out: bytes = b"",
        *,
        err: bytes = b"",
        code: int = 0,
        hangs: bool = False,
        stops_reading: bool = False,
        ignores_terminate: bool = False,
    ) -> None:
        self.out = out
        self.err = err
        self.code = code
        self.hangs = hangs
        self.stops_reading = stops_reading
        self.ignores_terminate = ignores_terminate
        self.received = bytearray()
        self.signals: list[str] = []
        self.returncode: int | None = None
        self._input_ended = asyncio.Event()
        self._exited = asyncio.Event()
        self.stdin = self
        self.stdout = _Out(self)
        self.stderr = _Err(self)

    # stdin
    def write(self, data: bytes) -> None:
        self.received.extend(data)

    async def drain(self) -> None:
        if self.stops_reading:
            raise BrokenPipeError

    def close(self) -> None:
        self._input_ended.set()

    # process
    def _exit(self, code: int) -> None:
        if self.returncode is None:
            self.returncode = code
        self._exited.set()

    async def finished(self) -> None:
        if self.hangs:
            await self._exited.wait()
        else:
            await self._input_ended.wait()
            self._exit(self.code)

    async def communicate(self, input: bytes) -> tuple[bytes, None]:
        self.write(input)
        self.close()
        await self.finished()
        return self.out, None

    async def wait(self) -> int | None:
        await self._exited.wait()
        return self.returncode

    def terminate(self) -> None:
        self.signals.append("terminate")
        if not self.ignores_terminate:
            self._exit(-15)

    def kill(self) -> None:
        self.signals.append("kill")
        self._exit(-9)


class _Out:
    def __init__(self, process: FakeProcess) -> None:
        self.process = process
        self.position = 0

    async def read(self, size: int) -> bytes:
        # A hanging process shows what it has, then goes quiet without exiting.
        if self.process.hangs and self.position >= len(self.process.out):
            await self.process.finished()
            return b""
        if not self.process.hangs:
            await self.process._input_ended.wait()
        data = self.process.out[self.position : self.position + size]
        self.position += len(data)
        if not data:
            await self.process.finished()
        return data


class _Err:
    def __init__(self, process: FakeProcess) -> None:
        self.process = process

    async def read(self) -> bytes:
        await self.process.finished()
        return self.process.err


class FakeTools:
    """``ffmpeg`` and ``ffprobe`` on the PATH, answering with prepared processes."""

    def __init__(self) -> None:
        self.installed = {"ffmpeg", "ffprobe"}
        self.make: dict[str, Callable[[], FakeProcess]] = {
            "ffmpeg": lambda: FakeProcess(b"mp4-bytes"),
            "ffprobe": lambda: FakeProcess(probe_json("h264", "aac")),
        }
        self.runs: list[tuple[list[str], FakeProcess]] = []

    def which(self, name: str) -> str | None:
        return f"/usr/bin/{name}" if name in self.installed else None

    async def spawn(self, *argv: str, **_: Any) -> FakeProcess:
        process = self.make[argv[0]]()
        self.runs.append((list(argv), process))
        return process

    def ran(self, name: str) -> list[tuple[list[str], FakeProcess]]:
        return [run for run in self.runs if run[0][0] == name]


def probe_json(video: str | None, audio: str | None) -> bytes:
    streams = [{"codec_type": "data"}]
    streams += [{"codec_type": "video", "codec_name": video}] if video else []
    streams += [{"codec_type": "audio", "codec_name": audio}] if audio else []
    return json.dumps({"streams": streams}).encode()


def install_fake_tools(monkeypatch: pytest.MonkeyPatch) -> FakeTools:
    fake = FakeTools()
    monkeypatch.setattr(shutil, "which", fake.which)
    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake.spawn)
    monkeypatch.setattr(transcode, "_mkv_remux_cache", OrderedDict())
    monkeypatch.setattr(subtitles, "_tracks_cache", OrderedDict())
    monkeypatch.setattr(subtitles, "_vtt_cache", OrderedDict())
    return fake


@pytest.fixture
def tools(monkeypatch: pytest.MonkeyPatch) -> FakeTools:
    return install_fake_tools(monkeypatch)


@pytest.fixture
def out_of_time(monkeypatch: pytest.MonkeyPatch) -> None:
    """Every ``wait_for`` runs out at once, whatever its limit."""
    real = asyncio.wait_for

    async def expired(awaitable: Coroutine[Any, Any, Any], timeout: float | None) -> Any:  # noqa: ASYNC109
        return await real(awaitable, 0)

    monkeypatch.setattr(asyncio, "wait_for", expired)


class VideoNas:
    def __init__(self, files: dict[str, bytes]) -> None:
        self.files = files
        self.sizes: dict[str, int] = {}
        self.folders: set[str] = set()
        self.reads: list[tuple[str, int, int | None]] = []
        self.closed = 0
        #: Fail reading once this many chunks were delivered.
        self.fail_after: int | None = None
        self.list_fails = False

    async def check(self, target: NasTarget) -> None: ...

    async def stat(self, target: NasTarget, path: str) -> NasEntry:
        name = path.rsplit("/", 1)[-1]
        if path in self.folders:
            return NasEntry(name, path, True, 0, _MTIME)
        if path not in self.files:
            raise NasError("not_found", "Gone.")
        size = self.sizes.get(path, len(self.files[path]))
        return NasEntry(name, path, False, size, _MTIME)

    async def list_dir(self, target: NasTarget, path: str) -> NasListing:
        if self.list_fails:
            raise NasError("access_denied", "No.")
        return NasListing([await self.stat(target, name) for name in self.files], False)

    async def read(
        self, target: NasTarget, path: str, start: int = 0, end: int | None = None
    ) -> AsyncIterator[bytes]:
        self.reads.append((path, start, end))
        try:
            for number, chunk in enumerate(iter_bytes(self.files[path], start, end)):
                if number == self.fail_after:
                    raise NasError("unreachable", "The NAS could not be reached.")
                yield chunk
            if self.fail_after is not None:
                raise NasError("unreachable", "The NAS could not be reached.")
        finally:
            self.closed += 1


def _nas(data: bytes = b"matroska", name: str = "movie.mkv") -> VideoNas:
    return VideoNas({name: data})


async def _body(response: Response) -> bytes:
    return b"".join([chunk async for chunk in response.body_iterator])  # type: ignore[attr-defined]


class TestWhenMkvNeedsFfmpeg:
    async def _needs(self, nas: VideoNas) -> bool:
        return await transcode.mkv_needs_remux(nas, _TARGET, await nas.stat(_TARGET, "movie.mkv"))

    @pytest.mark.parametrize(
        ("video", "audio", "expected"),
        [
            ("h264", "aac", False),
            ("VP9", "opus", False),
            ("h264", None, False),
            ("hevc", "aac", True),
            ("h264", "ac3", True),
        ],
    )
    async def test_depends_on_the_codecs(
        self, tools: FakeTools, video: str, audio: str | None, expected: bool
    ) -> None:
        tools.make["ffprobe"] = lambda: FakeProcess(probe_json(video, audio))
        assert await self._needs(_nas()) is expected

    async def test_only_the_first_tracks_count(self, tools: FakeTools) -> None:
        streams = [
            {"codec_type": "video", "codec_name": "h264"},
            {"codec_type": "audio", "codec_name": "aac"},
            {"codec_type": "video", "codec_name": "mjpeg"},  # cover art
            {"codec_type": "audio", "codec_name": "dts"},
        ]
        tools.make["ffprobe"] = lambda: FakeProcess(json.dumps({"streams": streams}).encode())
        assert await self._needs(_nas()) is False

    async def test_seeking_does_not_probe_again(self, tools: FakeTools) -> None:
        tools.make["ffprobe"] = lambda: FakeProcess(probe_json("hevc", "aac"))
        nas = _nas(b"x" * 600_000)
        assert [await self._needs(nas) for _ in range(3)] == [True, True, True]
        # One bounded read of the header, not of the film.
        assert nas.reads == [("movie.mkv", 0, transcode._MKV_PROBE_BYTES - 1)]
        assert len(tools.runs) == 1

    async def test_old_answers_are_forgotten(
        self, tools: FakeTools, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(transcode, "_PROBE_CACHE_MAX", 1)
        nas = VideoNas({"a.mkv": b"a", "b.mkv": b"b"})
        for name in ("a.mkv", "b.mkv", "b.mkv", "a.mkv"):
            await transcode.mkv_needs_remux(nas, _TARGET, await nas.stat(_TARGET, name))
        assert [path for path, _, _ in nas.reads] == ["a.mkv", "b.mkv", "a.mkv"]

    async def test_without_ffprobe_or_bytes_it_plays_directly(self, tools: FakeTools) -> None:
        empty = _nas(b"")
        assert await self._needs(empty) is False
        tools.installed = {"ffmpeg"}
        nas = _nas()
        assert await self._needs(nas) is False
        assert empty.reads == nas.reads == []

    @pytest.mark.parametrize(
        "answer",
        [
            {"code": 1, "out": b"{}"},
            {"out": b""},
            {"out": b"not json"},
            {"out": b"{}"},
            {"out": probe_json(None, "aac")},
        ],
    )
    async def test_an_unreadable_header_is_tried_directly_and_asked_again(
        self, tools: FakeTools, answer: dict[str, Any]
    ) -> None:
        tools.make["ffprobe"] = lambda: FakeProcess(**answer)
        nas = _nas()
        assert await self._needs(nas) is False
        assert await self._needs(nas) is False
        assert len(tools.runs) == 2

    async def test_a_nas_that_stops_answering(self, tools: FakeTools) -> None:
        nas = _nas()
        nas.fail_after = 0
        assert await self._needs(nas) is False
        assert nas.closed == 1 and tools.runs == []

    async def test_a_stuck_probe_is_killed(self, tools: FakeTools, out_of_time: None) -> None:
        tools.make["ffprobe"] = lambda: FakeProcess(probe_json("hevc", "aac"), hangs=True)
        assert await self._needs(_nas()) is False
        assert tools.runs[0][1].signals == ["kill"]


class TestCompatStream:
    async def _stream(self, nas: VideoNas) -> Response:
        (name,) = nas.files
        return await transcode.stream_compat_mp4(nas, _TARGET, await nas.stat(_TARGET, name))

    @staticmethod
    def _codecs(argv: list[str]) -> tuple[str, str]:
        return argv[argv.index("-c:v") + 1], argv[argv.index("-c:a") + 1]

    async def test_the_whole_file_goes_through_ffmpeg(self, tools: FakeTools) -> None:
        data = bytes(range(256)) * 4096  # 1 MiB: more than the probed head
        nas = _nas(data, "clip.avi")
        response = await self._stream(nas)
        assert await _body(response) == b"mp4-bytes"

        ((argv, ffmpeg),) = tools.ran("ffmpeg")
        assert bytes(ffmpeg.received) == data
        assert ffmpeg.signals == []
        assert nas.reads == [("clip.avi", 0, None)] and nas.closed == 1
        assert self._codecs(argv) == ("copy", "copy")
        assert response.media_type == "video/mp4"
        assert response.headers["accept-ranges"] == "none"
        assert response.headers["content-disposition"].startswith("inline;")
        assert "sandbox" in response.headers["content-security-policy"]

    @pytest.mark.parametrize(
        ("video", "audio", "expected"),
        [("h264", "dts", ("copy", "aac")), ("hevc", "aac", ("libx264", "copy"))],
    )
    async def test_only_what_browsers_cannot_play_is_converted(
        self, tools: FakeTools, video: str, audio: str, expected: tuple[str, str]
    ) -> None:
        tools.make["ffprobe"] = lambda: FakeProcess(probe_json(video, audio))
        await _body(await self._stream(_nas()))
        assert self._codecs(tools.ran("ffmpeg")[0][0]) == expected

    async def test_without_ffprobe_everything_is_converted(self, tools: FakeTools) -> None:
        tools.installed = {"ffmpeg"}
        await _body(await self._stream(_nas()))
        assert tools.ran("ffprobe") == []
        assert self._codecs(tools.ran("ffmpeg")[0][0]) == ("libx264", "aac")

    async def test_an_empty_file(self, tools: FakeTools) -> None:
        tools.make["ffmpeg"] = lambda: FakeProcess(b"", code=1)
        assert await _body(await self._stream(_nas(b""))) == b""
        assert tools.ran("ffmpeg")[0][1].received == b""

    async def test_a_nas_that_is_off_is_an_error_not_an_empty_video(self, tools: FakeTools) -> None:
        nas = _nas()
        nas.fail_after = 0
        with pytest.raises(BadRequestError) as caught:
            await self._stream(nas)
        assert caught.value.code == "nas_unreachable"
        assert nas.closed == 1 and tools.runs == []

    async def test_losing_the_nas_halfway_ends_the_stream(self, tools: FakeTools) -> None:
        nas = _nas(b"x" * 1_000_000)
        nas.fail_after = 3
        assert await _body(await self._stream(nas)) == b"mp4-bytes"
        assert 0 < len(tools.ran("ffmpeg")[0][1].received) < 1_000_000

    async def test_ffmpeg_giving_up_early_ends_the_stream(self, tools: FakeTools) -> None:
        tools.make["ffmpeg"] = lambda: FakeProcess(b"partial", stops_reading=True)
        nas = _nas(b"x" * 1_000_000)
        assert await _body(await self._stream(nas)) == b"partial"
        assert nas.closed == 1

    async def _leave_after_first_chunk(self, nas: VideoNas) -> None:
        response = await self._stream(nas)
        chunks = response.body_iterator  # type: ignore[attr-defined]
        assert await anext(chunks) == b"mp4-bytes"
        await chunks.aclose()

    async def test_closing_the_player_stops_ffmpeg(self, tools: FakeTools) -> None:
        tools.make["ffmpeg"] = lambda: FakeProcess(b"mp4-bytes", hangs=True)
        nas = _nas()
        await self._leave_after_first_chunk(nas)
        assert tools.ran("ffmpeg")[0][1].signals == ["terminate"]
        assert nas.closed == 1

    async def test_an_ffmpeg_that_will_not_stop_is_killed(
        self, tools: FakeTools, out_of_time: None
    ) -> None:
        tools.make["ffmpeg"] = lambda: FakeProcess(b"mp4-bytes", hangs=True, ignores_terminate=True)
        await self._leave_after_first_chunk(_nas())
        assert tools.ran("ffmpeg")[0][1].signals == ["terminate", "kill"]


_TRACKS = json.dumps(
    {
        "streams": [
            {"index": 0, "codec_type": "video", "codec_name": "h264"},
            {
                "index": 1,
                "codec_type": "audio",
                "codec_name": "aac",
                "tags": {"language": "eng"},
                "disposition": {"default": 1},
            },
            {"index": 2, "codec_type": "subtitle", "codec_name": "subrip", "tags": {"title": "VI"}},
        ]
    }
).encode()


class TestTrackList:
    async def _tracks(
        self, nas: VideoNas, name: str = "movie.mkv", *, allow_siblings: bool = False
    ) -> subtitles.NasMediaTracksRead:
        return await subtitles.list_nas_media_tracks(
            nas,
            _TARGET,
            await nas.stat(_TARGET, name),
            allow_siblings=allow_siblings,
            subtitle_url_for=lambda extra: f"/sub?{extra}",
        )

    async def test_embedded_tracks_are_offered_and_remembered(self, tools: FakeTools) -> None:
        tools.make["ffprobe"] = lambda: FakeProcess(_TRACKS)
        nas = _nas()
        first = await self._tracks(nas)
        assert [(t.id, t.label, t.src) for t in first.subtitles] == [
            ("embedded:2", "VI", "/sub?{'stream': '2'}")
        ]
        assert [(t.id, t.language, t.is_default, t.src) for t in first.audio] == [
            ("embedded:1", "eng", True, None)
        ]
        assert await self._tracks(nas) == first
        assert len(tools.runs) == 1

    async def test_old_answers_are_forgotten(
        self, tools: FakeTools, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(subtitles, "_PROBE_CACHE_MAX", 1)
        nas = VideoNas({"a.mkv": b"a", "b.mkv": b"b"})
        for name in ("a.mkv", "b.mkv", "b.mkv", "a.mkv"):
            await self._tracks(nas, name)
        assert [path for path, _, _ in nas.reads] == ["a.mkv", "b.mkv", "a.mkv"]

    async def test_a_document_has_no_tracks(self, tools: FakeTools) -> None:
        nas = VideoNas({"report.pdf": b"%PDF", "report.srt": b"x"})
        tracks = await self._tracks(nas, "report.pdf", allow_siblings=True)
        assert tracks.subtitles == tracks.audio == []
        assert nas.reads == []

    async def test_an_unlistable_folder_still_shows_embedded_tracks(self, tools: FakeTools) -> None:
        tools.make["ffprobe"] = lambda: FakeProcess(_TRACKS)
        nas = _nas()
        nas.list_fails = True
        tracks = await self._tracks(nas, allow_siblings=True)
        assert [t.id for t in tracks.subtitles] == ["embedded:2"]

    async def test_without_ffmpeg_only_subtitle_files_are_offered(self, tools: FakeTools) -> None:
        tools.installed = set()
        nas = VideoNas({"movie.mkv": b"x", "movie.srt": b"x"})
        tracks = await self._tracks(nas, allow_siblings=True)
        assert [t.id for t in tracks.subtitles] == ["file:movie.srt"]
        assert tracks.audio == [] and nas.reads == []

    @pytest.mark.parametrize("problem", ["nas_down", "no_bytes", "ffprobe_failed"])
    async def test_a_video_that_cannot_be_probed_has_no_tracks(
        self, tools: FakeTools, problem: str
    ) -> None:
        nas = _nas(b"" if problem == "no_bytes" else b"x")
        nas.sizes["movie.mkv"] = 100  # what the folder said before the file changed
        if problem == "nas_down":
            nas.fail_after = 0
        tools.make["ffprobe"] = lambda: FakeProcess(_TRACKS, code=1)
        tracks = await self._tracks(nas)
        assert tracks.subtitles == tracks.audio == []
        assert len(tools.runs) == (1 if problem == "ffprobe_failed" else 0)
        assert nas.closed == 1

    async def test_a_stuck_probe_is_killed(self, tools: FakeTools, out_of_time: None) -> None:
        tools.make["ffprobe"] = lambda: FakeProcess(_TRACKS, hangs=True)
        assert (await self._tracks(_nas())).audio == []
        assert tools.runs[0][1].signals == ["kill"]


class TestSubtitleFile:
    async def _read(self, nas: VideoNas, filename: str) -> bytes:
        video = await nas.stat(_TARGET, "Videos/movie.mkv")
        return await subtitles.read_sibling_subtitle(nas, _TARGET, video, filename)

    def _folder(self, data: bytes = _VTT) -> VideoNas:
        return VideoNas({"Videos/movie.mkv": b"x", "Videos/movie.vtt": data})

    async def test_only_subtitle_files_can_be_read(self) -> None:
        nas = self._folder()
        nas.files["Videos/secrets.txt"] = b"x"
        with pytest.raises(NotFoundError):
            await self._read(nas, "secrets.txt")
        assert nas.reads == []

    async def test_a_missing_file(self) -> None:
        with pytest.raises(BadRequestError) as caught:
            await self._read(self._folder(), "other.vtt")
        assert caught.value.code == "nas_not_found"

    async def test_a_folder_named_like_a_subtitle(self) -> None:
        nas = self._folder()
        nas.folders.add("Videos/extras.srt")
        with pytest.raises(NotFoundError):
            await self._read(nas, "extras.srt")

    async def test_a_nas_that_goes_away(self) -> None:
        nas = self._folder()
        nas.fail_after = 0
        with pytest.raises(BadRequestError) as caught:
            await self._read(nas, "movie.vtt")
        assert caught.value.code == "nas_unreachable"

    @pytest.mark.parametrize("claimed", [None, 5])
    async def test_an_oversized_file_is_refused_whatever_its_listed_size(
        self, monkeypatch: pytest.MonkeyPatch, claimed: int | None
    ) -> None:
        monkeypatch.setattr(subtitles, "MAX_SUBTITLE_BYTES", 10)
        nas = self._folder()
        if claimed is not None:
            nas.sizes["Videos/movie.vtt"] = claimed
        with pytest.raises(ServiceUnavailableError, match="too large"):
            await self._read(nas, "movie.vtt")
        # Never more than one byte past the limit is pulled off the NAS.
        assert nas.reads == ([] if claimed is None else [("Videos/movie.vtt", 0, 10)])


class TestEmbeddedSubtitle:
    async def _extract(self, nas: VideoNas, stream: int = 2) -> bytes:
        entry = await nas.stat(_TARGET, "movie.mkv")
        return await subtitles.extract_nas_embedded_subtitle(nas, _TARGET, entry, stream)

    @pytest.fixture(autouse=True)
    def _converts(self, tools: FakeTools) -> None:
        tools.make["ffmpeg"] = lambda: FakeProcess(_VTT)

    async def test_a_cut_off_track_is_an_error_and_not_remembered(self, tools: FakeTools) -> None:
        tools.make["ffmpeg"] = lambda: FakeProcess(b"WEBVTT\n\npartial")
        nas = _nas(b"x" * 600_000)
        nas.fail_after = 1
        with pytest.raises(ServiceUnavailableError, match="stopped answering"):
            await self._extract(nas)

        nas.fail_after = None
        tools.make["ffmpeg"] = lambda: FakeProcess(_VTT)
        assert await self._extract(nas) == _VTT

    async def test_the_chosen_stream_is_converted_once(self, tools: FakeTools) -> None:
        data = b"x" * 600_000
        nas = _nas(data)
        assert await self._extract(nas) == _VTT
        assert await self._extract(nas) == _VTT
        ((argv, ffmpeg),) = tools.runs
        assert argv[argv.index("-map") + 1] == "0:2"
        assert bytes(ffmpeg.received) == data
        assert nas.closed == 1

    async def test_old_answers_are_forgotten(
        self, tools: FakeTools, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(subtitles, "_VTT_CACHE_MAX", 1)
        nas = _nas()
        for stream in (2, 3, 3, 2):
            await self._extract(nas, stream)
        assert [argv[argv.index("-map") + 1] for argv, _ in tools.runs] == ["0:2", "0:3", "0:2"]

    async def test_ffmpeg_may_stop_reading_once_it_has_everything(self, tools: FakeTools) -> None:
        tools.make["ffmpeg"] = lambda: FakeProcess(_VTT, stops_reading=True)
        assert await self._extract(_nas(b"x" * 600_000)) == _VTT

    async def test_an_impossible_track_number(self, tools: FakeTools) -> None:
        with pytest.raises(BadRequestError):
            await self._extract(_nas(), -1)
        assert tools.runs == []

    async def test_a_server_without_ffmpeg_says_so(self, tools: FakeTools) -> None:
        tools.installed = {"ffmpeg"}
        with pytest.raises(ServiceUnavailableError, match="not available on this server"):
            await self._extract(_nas())

    async def test_a_nas_that_is_off(self, tools: FakeTools) -> None:
        nas = _nas()
        nas.fail_after = 0
        with pytest.raises(BadRequestError) as caught:
            await self._extract(nas)
        assert caught.value.code == "nas_unreachable"
        assert nas.closed == 1 and tools.runs == []

    async def test_a_failed_conversion_is_not_remembered(self, tools: FakeTools) -> None:
        tools.make["ffmpeg"] = lambda: FakeProcess(b"", err=b"no such stream", code=1)
        nas = _nas(b"")
        with pytest.raises(ServiceUnavailableError, match="could not be extracted"):
            await self._extract(nas)
        tools.make["ffmpeg"] = lambda: FakeProcess(_VTT)
        assert await self._extract(nas) == _VTT

    async def test_an_endless_track_is_cut_off(
        self, tools: FakeTools, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(subtitles, "MAX_SUBTITLE_BYTES", 10)
        tools.make["ffmpeg"] = lambda: FakeProcess(_VTT, hangs=True)
        nas = _nas()
        with pytest.raises(ServiceUnavailableError, match="too large"):
            await self._extract(nas)
        assert tools.runs[0][1].signals == ["kill"]
        assert nas.closed == 1

    async def test_a_stuck_conversion_is_killed(self, tools: FakeTools, out_of_time: None) -> None:
        tools.make["ffmpeg"] = lambda: FakeProcess(b"", hangs=True)
        nas = _nas()
        with pytest.raises(ServiceUnavailableError, match="timed out"):
            await self._extract(nas)
        assert tools.runs[0][1].signals == ["kill"]
        assert nas.closed == 1
