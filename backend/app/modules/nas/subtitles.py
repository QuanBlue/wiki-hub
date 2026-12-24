"""Subtitle and audio tracks for NAS video files.

Mirrors ``app.api.v1.attachments.list_media_tracks`` / ``read_subtitle_track``:
- sibling ``.srt`` / ``.vtt`` files sitting in the same NAS folder (when the
  reader has access to that folder, i.e. My NAS or a shared folder);
- embedded subtitle and audio streams inside the container (MKV, MP4, WebM…),
  probed from the start of the file with ``ffprobe`` and converted to WebVTT
  on demand with ``ffmpeg``.
"""

from __future__ import annotations

import asyncio
import contextlib
from collections import OrderedDict
from collections.abc import Callable
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.core.exceptions import BadRequestError, NotFoundError, ServiceUnavailableError
from app.core.logging import get_logger
from app.modules.attachments.media_tracks import (
    EXTRACT_TIMEOUT_SECONDS,
    MAX_SUBTITLE_BYTES,
    SAFE_INPUT_ARGS,
    EmbeddedTrack,
    ffmpeg_available,
    parse_probe_output,
    subtitle_extension,
    subtitle_file_to_vtt,
)
from app.modules.nas.client import NasBackend, NasEntry, NasError, NasTarget
from app.modules.nas.content import guess_content_type
from app.modules.nas.paths import join, parent_of

logger = get_logger(__name__)

_PROBE_BYTES = 512 * 1024
_PROBE_CACHE_MAX = 256
_VTT_CACHE_MAX = 32

_tracks_cache: OrderedDict[tuple[str, str, int, datetime | None], list[EmbeddedTrack]] = (
    OrderedDict()
)
_vtt_cache: OrderedDict[tuple[str, str, int, datetime | None, int], bytes] = OrderedDict()


class NasMediaTrackRead(BaseModel):
    id: str
    kind: Literal["subtitle", "audio"]
    label: str
    language: str | None = None
    src: str | None = None
    is_default: bool = False


class NasMediaTracksRead(BaseModel):
    subtitles: list[NasMediaTrackRead]
    audio: list[NasMediaTrackRead]


def _filename_stem(filename: str) -> str:
    return filename.rsplit(".", 1)[0].lower() if "." in filename else filename.lower()


async def _read_up_to(
    backend: NasBackend, target: NasTarget, path: str, limit: int
) -> bytes:
    end = limit - 1 if limit > 0 else 0
    chunks = backend.read(target, path, 0, end)
    buf = bytearray()
    try:
        async for chunk in chunks:
            buf.extend(chunk)
            if len(buf) >= limit:
                break
    finally:
        await chunks.aclose()  # type: ignore[attr-defined]
    return bytes(buf[:limit])


async def probe_nas_embedded_tracks(
    backend: NasBackend, target: NasTarget, entry: NasEntry
) -> list[EmbeddedTrack]:
    """List embedded subtitle and audio streams by probing the start of the file."""
    cache_key = (target.key, entry.path, entry.size, entry.modified_at)
    cached = _tracks_cache.get(cache_key)
    if cached is not None:
        _tracks_cache.move_to_end(cache_key)
        return cached

    if entry.size <= 0 or not ffmpeg_available():
        return []

    try:
        head = await _read_up_to(backend, target, entry.path, min(entry.size, _PROBE_BYTES))
    except NasError:
        return []
    if not head:
        return []

    proc = await asyncio.create_subprocess_exec(
        "ffprobe",
        "-v",
        "error",
        "-print_format",
        "json",
        *SAFE_INPUT_ARGS,
        "-show_streams",
        "-show_entries",
        "stream=index,codec_type,codec_name:stream_tags=language,title:stream_disposition=default",
        "-",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )
    try:
        stdout, _ = await asyncio.wait_for(proc.communicate(input=head), timeout=10)
    except TimeoutError:
        with contextlib.suppress(ProcessLookupError):
            proc.kill()
        await proc.wait()
        return []
    if proc.returncode != 0 or not stdout:
        return []

    tracks = parse_probe_output(stdout.decode("utf-8", "replace"))
    _tracks_cache[cache_key] = tracks
    if len(_tracks_cache) > _PROBE_CACHE_MAX:
        _tracks_cache.popitem(last=False)
    return tracks


async def list_nas_media_tracks(
    backend: NasBackend,
    target: NasTarget,
    entry: NasEntry,
    *,
    allow_siblings: bool,
    subtitle_url_for: Callable[[dict[str, str]], str],
) -> NasMediaTracksRead:
    """Build the subtitle & audio track list for a NAS video file."""
    media_type = guess_content_type(entry.name)
    if not media_type.startswith(("video/", "audio/")):
        return NasMediaTracksRead(subtitles=[], audio=[])

    subtitles: list[NasMediaTrackRead] = []
    audio: list[NasMediaTrackRead] = []

    if allow_siblings:
        folder = parent_of(entry.path)
        try:
            listing = await backend.list_dir(target, folder)
        except NasError:
            listing = None
        if listing is not None:
            stem = _filename_stem(entry.name)
            companions = [
                sibling
                for sibling in listing.entries
                if not sibling.is_dir and subtitle_extension(sibling.name) is not None
            ]
            # Put subtitle files matching the video's name first.
            companions.sort(
                key=lambda item: (not _filename_stem(item.name).startswith(stem), item.name.lower())
            )
            for companion in companions:
                subtitles.append(
                    NasMediaTrackRead(
                        id=f"file:{companion.name}",
                        kind="subtitle",
                        label=companion.name,
                        src=subtitle_url_for({"file": companion.name}),
                    )
                )

    embedded = await probe_nas_embedded_tracks(backend, target, entry)
    for track in embedded:
        item = NasMediaTrackRead(
            id=f"embedded:{track.stream_index}",
            kind=track.kind,
            label=track.label,
            language=track.language,
            is_default=track.is_default,
            src=(
                subtitle_url_for({"stream": str(track.stream_index)})
                if track.kind == "subtitle"
                else None
            ),
        )
        (subtitles if track.kind == "subtitle" else audio).append(item)

    return NasMediaTracksRead(subtitles=subtitles, audio=audio)


async def read_sibling_subtitle(
    backend: NasBackend, target: NasTarget, video_entry: NasEntry, filename: str
) -> bytes:
    """Read a companion ``.srt``/``.vtt`` from the same NAS folder and convert to WebVTT."""
    clean = filename.strip()
    if not clean or "/" in clean or "\\" in clean or clean in (".", ".."):
        raise BadRequestError("Invalid subtitle filename.")
    if subtitle_extension(clean) is None:
        raise NotFoundError("That file is not a subtitle file.")

    folder = parent_of(video_entry.path)
    sibling_path = join(folder, clean)
    try:
        info = await backend.stat(target, sibling_path)
    except NasError as exc:
        from app.modules.nas.connections import nas_error

        raise nas_error(exc) from exc
    if info.is_dir:
        raise NotFoundError("That item is a folder, not a subtitle file.")
    if info.size > MAX_SUBTITLE_BYTES:
        raise ServiceUnavailableError("The subtitle file is too large to display.")

    try:
        data = await _read_up_to(backend, target, sibling_path, MAX_SUBTITLE_BYTES + 1)
    except NasError as exc:
        from app.modules.nas.connections import nas_error

        raise nas_error(exc) from exc
    if len(data) > MAX_SUBTITLE_BYTES:
        raise ServiceUnavailableError("The subtitle file is too large to display.")
    return subtitle_file_to_vtt(data, clean)


async def extract_nas_embedded_subtitle(
    backend: NasBackend, target: NasTarget, entry: NasEntry, stream_index: int
) -> bytes:
    """Extract one embedded subtitle stream from a NAS video as WebVTT."""
    if stream_index < 0:
        raise BadRequestError("The subtitle track is invalid.")
    if not ffmpeg_available():
        raise ServiceUnavailableError("Embedded subtitles are not available on this server.")

    cache_key = (target.key, entry.path, entry.size, entry.modified_at, stream_index)
    cached = _vtt_cache.get(cache_key)
    if cached is not None:
        _vtt_cache.move_to_end(cache_key)
        return cached

    chunks = backend.read(target, entry.path, 0, None)
    try:
        first = await anext(chunks, b"")
    except NasError as exc:
        from app.modules.nas.connections import nas_error

        await chunks.aclose()  # type: ignore[attr-defined]
        raise nas_error(exc) from exc

    proc = await asyncio.create_subprocess_exec(
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        *SAFE_INPUT_ARGS,
        "-i",
        "pipe:0",
        "-vn",
        "-an",
        "-dn",
        "-map",
        f"0:{stream_index}",
        "-f",
        "webvtt",
        "pipe:1",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )

    read_error: NasError | None = None

    async def feed() -> None:
        nonlocal read_error
        assert proc.stdin is not None
        try:
            if first:
                proc.stdin.write(first)
                await proc.stdin.drain()
            async for chunk in chunks:
                proc.stdin.write(chunk)
                await proc.stdin.drain()
        except NasError as exc:
            read_error = exc
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            with contextlib.suppress(Exception):
                proc.stdin.close()

    async def read_stdout() -> bytes:
        assert proc.stdout is not None
        out = bytearray()
        while True:
            chunk = await proc.stdout.read(65536)
            if not chunk:
                break
            out.extend(chunk)
            if len(out) > MAX_SUBTITLE_BYTES:
                raise ServiceUnavailableError("The subtitle track is too large to display.")
        return bytes(out)

    async def collect() -> tuple[bytes, bytes]:
        assert proc.stderr is not None
        # Drain stdout and stderr concurrently so stderr output can never fill
        # the OS pipe buffer and deadlock ffmpeg on a large MKV.
        out, err = await asyncio.gather(read_stdout(), proc.stderr.read())
        await proc.wait()
        return out, err

    feeder = asyncio.create_task(feed())
    try:
        stdout, stderr = await asyncio.wait_for(collect(), timeout=EXTRACT_TIMEOUT_SECONDS)
    except TimeoutError:
        with contextlib.suppress(ProcessLookupError):
            proc.kill()
        await proc.wait()
        raise ServiceUnavailableError("Reading the subtitle track timed out.") from None
    finally:
        feeder.cancel()
        with contextlib.suppress(asyncio.CancelledError, Exception):
            await feeder
        if proc.returncode is None:
            with contextlib.suppress(ProcessLookupError):
                proc.kill()
            await proc.wait()
        await chunks.aclose()  # type: ignore[attr-defined]

    if read_error is not None:
        # ffmpeg ends normally on the part it was given; keeping that would
        # serve a cut-off track from the cache from now on.
        raise ServiceUnavailableError("The NAS stopped answering while the subtitles were read.")
    if proc.returncode != 0:
        logger.warning(
            "nas.subtitle_extract_failed",
            stream=stream_index,
            returncode=proc.returncode,
            stderr=stderr.decode("utf-8", "replace")[-300:],
        )
        raise ServiceUnavailableError("The subtitle track could not be extracted.")

    _vtt_cache[cache_key] = stdout
    if len(_vtt_cache) > _VTT_CACHE_MAX:
        _vtt_cache.popitem(last=False)
    return stdout
