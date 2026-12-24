"""On-the-fly browser-compatible MP4 streaming for NAS videos.

Browsers cannot natively play Matroska (``.mkv``), AVI, MPEG-TS, WMV, or
videos with non-web codecs (e.g. HEVC/AC3/DTS) inside ``<video>``. This module
pipes bytes from the NAS backend into ``ffmpeg`` and streams fragmented MP4
straight back to the browser — never writing a temporary file to disk.

When the input already carries H.264 video (the common ``.mkv`` case), video
frames are remuxed with ``-c:v copy`` (near-zero CPU, original quality) and
only incompatible audio tracks are transcoded to AAC.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import shutil
from collections import OrderedDict
from collections.abc import AsyncIterator
from datetime import datetime

from fastapi import Response
from fastapi.responses import StreamingResponse

from app.core.logging import get_logger
from app.modules.attachments.media_tracks import SAFE_INPUT_ARGS
from app.modules.nas.client import NasBackend, NasEntry, NasError, NasTarget
from app.modules.nas.content import content_disposition, security_headers

logger = get_logger(__name__)

_PROBE_BYTES = 512 * 1024
_MKV_PROBE_BYTES = 256 * 1024
_OUTPUT_CHUNK = 64 * 1024
_BROWSER_VIDEO_CODECS = {"h264"}
_BROWSER_AUDIO_CODECS = {"aac"}
_DIRECT_MKV_VIDEO_CODECS = {"h264", "vp8", "vp9", "av1"}
_DIRECT_MKV_AUDIO_CODECS = {"aac", "opus", "vorbis", "mp3", "flac"}
_PROBE_CACHE_MAX = 256

_mkv_remux_cache: OrderedDict[tuple[str, str, int, datetime | None], bool] = OrderedDict()


def ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None


async def mkv_needs_remux(backend: NasBackend, target: NasTarget, entry: NasEntry) -> bool:
    """Return True when an ``.mkv`` carries codecs browsers cannot play natively.

    Cached by ``(connection, path, size, mtime)`` so subsequent Range requests
    while scrubbing the timeline pay zero probe overhead.
    """
    cache_key = (target.key, entry.path, entry.size, entry.modified_at)
    cached = _mkv_remux_cache.get(cache_key)
    if cached is not None:
        _mkv_remux_cache.move_to_end(cache_key)
        return cached

    if entry.size <= 0 or shutil.which("ffprobe") is None:
        return False

    end = min(entry.size - 1, _MKV_PROBE_BYTES - 1)
    chunks = backend.read(target, entry.path, 0, end)
    try:
        head = await _read_head(chunks, _MKV_PROBE_BYTES)
    except NasError:
        return False
    finally:
        await chunks.aclose()  # type: ignore[attr-defined]

    video_codec, audio_codec = await _probe_codecs(head)
    if video_codec is None:
        # Unprobed / unknown header: let direct streaming + client onError fallback decide.
        return False
    direct_ok = video_codec in _DIRECT_MKV_VIDEO_CODECS and (
        audio_codec is None or audio_codec in _DIRECT_MKV_AUDIO_CODECS
    )
    needs_remux = not direct_ok
    _mkv_remux_cache[cache_key] = needs_remux
    if len(_mkv_remux_cache) > _PROBE_CACHE_MAX:
        _mkv_remux_cache.popitem(last=False)
    return needs_remux


async def _probe_codecs(head: bytes) -> tuple[str | None, str | None]:
    """Inspect the first chunk in memory with ``ffprobe`` (no extra SMB roundtrip)."""
    if not head or shutil.which("ffprobe") is None:
        return None, None
    proc = await asyncio.create_subprocess_exec(
        "ffprobe",
        "-v",
        "error",
        *SAFE_INPUT_ARGS,
        "-show_entries",
        "stream=codec_type,codec_name",
        "-of",
        "json",
        "-",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )
    try:
        stdout, _ = await asyncio.wait_for(proc.communicate(input=head), timeout=5)
    except TimeoutError:
        with contextlib.suppress(ProcessLookupError):
            proc.kill()
        await proc.wait()
        return None, None
    if proc.returncode != 0 or not stdout:
        return None, None
    try:
        data = json.loads(stdout)
    except ValueError:
        return None, None
    video_codec: str | None = None
    audio_codec: str | None = None
    for stream in data.get("streams") or []:
        kind = stream.get("codec_type")
        codec = (stream.get("codec_name") or "").lower()
        if kind == "video" and video_codec is None and codec:
            video_codec = codec
        elif kind == "audio" and audio_codec is None and codec:
            audio_codec = codec
    return video_codec, audio_codec


async def _read_head(chunks: AsyncIterator[bytes], limit: int) -> bytes:
    buf = bytearray()
    while len(buf) < limit:
        chunk = await anext(chunks, b"")
        if not chunk:
            break
        buf.extend(chunk)
    return bytes(buf)


async def stream_compat_mp4(
    backend: NasBackend, target: NasTarget, entry: NasEntry
) -> Response:
    """Remux/transcode a NAS video on the fly into fragmented MP4 for ``<video>``."""
    chunks = backend.read(target, entry.path, 0, None)
    try:
        head = await _read_head(chunks, _PROBE_BYTES)
    except NasError as exc:
        from app.modules.nas.connections import nas_error

        await chunks.aclose()  # type: ignore[attr-defined]
        raise nas_error(exc) from exc

    video_codec, audio_codec = await _probe_codecs(head)
    video_args = (
        ["-c:v", "copy"]
        if video_codec in _BROWSER_VIDEO_CODECS
        else ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "23", "-pix_fmt", "yuv420p"]
    )
    audio_args = (
        ["-c:a", "copy"]
        if audio_codec in _BROWSER_AUDIO_CODECS
        else ["-c:a", "aac", "-b:a", "192k", "-ac", "2"]
    )

    proc = await asyncio.create_subprocess_exec(
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        *SAFE_INPUT_ARGS,
        "-i",
        "pipe:0",
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        *video_args,
        *audio_args,
        "-f",
        "mp4",
        "-movflags",
        "frag_keyframe+empty_moov+default_base_moof",
        "pipe:1",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )

    async def feed() -> None:
        assert proc.stdin is not None
        try:
            if head:
                proc.stdin.write(head)
                await proc.stdin.drain()
            async for chunk in chunks:
                proc.stdin.write(chunk)
                await proc.stdin.drain()
        except (BrokenPipeError, ConnectionResetError, NasError):
            pass
        finally:
            with contextlib.suppress(Exception):
                proc.stdin.close()

    feeder = asyncio.create_task(feed())

    async def body() -> AsyncIterator[bytes]:
        assert proc.stdout is not None
        try:
            while True:
                data = await proc.stdout.read(_OUTPUT_CHUNK)
                if not data:
                    break
                yield data
        finally:
            feeder.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await feeder
            if proc.returncode is None:
                with contextlib.suppress(ProcessLookupError):
                    proc.terminate()
                try:
                    await asyncio.wait_for(proc.wait(), timeout=2)
                except TimeoutError:
                    with contextlib.suppress(ProcessLookupError):
                        proc.kill()
                    await proc.wait()
            await chunks.aclose()  # type: ignore[attr-defined]

    headers = {
        **security_headers(entry.name, inline=True),
        "Content-Disposition": content_disposition(entry.name, inline=True),
        # Fragmented MP4 is streamed live with unknown final byte length.
        "Accept-Ranges": "none",
    }
    return StreamingResponse(body(), media_type="video/mp4", headers=headers)
