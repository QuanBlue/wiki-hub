"""How a NAS file is handed to a browser - and what may never be shown inline.

A NAS holds whatever people put on it, including ``.html`` and ``.svg``. Served
inline from WikiHub's own origin, either would run script with the reader's
session. So only types a browser renders without executing anything (images
other than SVG, PDF, audio, video, plain text) are ever ``inline``; everything
else is an ``attachment`` typed as opaque bytes, and every response carries a
sandboxing CSP on top.
"""

from __future__ import annotations

import mimetypes
import re
import urllib.parse

_INLINE_PREFIXES = ("image/", "audio/", "video/")
_NEVER_INLINE = {"image/svg+xml"}
_TEXT_EXTENSIONS = {
    "txt",
    "md",
    "log",
    "csv",
    "tsv",
    "json",
    "yaml",
    "yml",
    "ini",
    "conf",
    "xml",
}
_OFFICE_EXTENSIONS = {
    "doc",
    "docx",
    "odt",
    "rtf",
    "xls",
    "xlsx",
    "ods",
    "csv",
    "ppt",
    "pptx",
    "odp",
}
_EXTRA_TYPES = {
    "mkv": "video/x-matroska",
    "webm": "video/webm",
    "m4v": "video/mp4",
    "mov": "video/quicktime",
    "avi": "video/x-msvideo",
    "flv": "video/x-flv",
    "wmv": "video/x-ms-wmv",
    "ts": "video/mp2t",
    "m2ts": "video/mp2t",
    "flac": "audio/flac",
    "m4a": "audio/mp4",
    "heic": "image/heic",
    "webp": "image/webp",
    "avif": "image/avif",
}
# Containers no browser can demux natively. Matroska (.mkv) is handled
# separately: Chromium demuxes it natively as video/webm with full byte-range
# seeking whenever its codecs are browser-compatible, falling back to ffmpeg
# only for incompatible codecs (e.g. HEVC/AC3/DTS) or browsers without MKV.
_REMUX_VIDEO_EXTENSIONS = {"avi", "flv", "wmv", "ts", "m2ts"}


def is_matroska(name: str) -> bool:
    return extension_of(name) == "mkv"


def needs_browser_remux(name: str) -> bool:
    """Video containers browsers cannot natively demux at all."""
    return extension_of(name) in _REMUX_VIDEO_EXTENSIONS


def extension_of(name: str) -> str:
    return name.rsplit(".", 1)[-1].lower() if "." in name else ""


def guess_content_type(name: str) -> str:
    ext = extension_of(name)
    if ext in _EXTRA_TYPES:
        return _EXTRA_TYPES[ext]
    guessed, _ = mimetypes.guess_type(f"x.{ext}") if ext else (None, None)
    return guessed or "application/octet-stream"


def is_previewable(name: str) -> bool:
    """Whether a browser can show this file inline without running anything."""
    content_type = guess_content_type(name)
    if content_type in _NEVER_INLINE:
        return False
    return (
        content_type.startswith(_INLINE_PREFIXES)
        or content_type == "application/pdf"
        or extension_of(name) in _TEXT_EXTENSIONS
    )


def is_office(name: str) -> bool:
    return extension_of(name) in _OFFICE_EXTENSIONS


def response_type(name: str, *, inline: bool) -> str:
    """The ``Content-Type`` to send: the real one only for safe inline types."""
    if inline and extension_of(name) in _TEXT_EXTENSIONS:
        return "text/plain; charset=utf-8"
    if inline and is_matroska(name):
        # Chromium's FFmpegDemuxer plays Matroska with full 206 byte-range
        # seeking when served as video/webm, but rejects video/x-matroska under
        # X-Content-Type-Options: nosniff.
        return "video/webm"
    if inline:
        return guess_content_type(name)
    return "application/octet-stream"


def content_disposition(name: str, *, inline: bool) -> str:
    clean = re.sub(r'[\r\n\\"]+', "", name) or "file"
    ascii_name = re.sub(r"[^\x20-\x7e]", "_", clean)
    encoded = urllib.parse.quote(clean, encoding="utf-8")
    kind = "inline" if inline else "attachment"
    return f"{kind}; filename=\"{ascii_name}\"; filename*=UTF-8''{encoded}"


def security_headers(name: str, *, inline: bool) -> dict[str, str]:
    """Headers for every NAS file response.

    ``sandbox`` would also stop Chromium's built-in PDF viewer, so an inline PDF
    gets a CSP without it; a PDF is never served as anything but ``application/pdf``.
    The viewer page embeds that PDF in an iframe, so only an inline PDF may be
    framed, and only by WikiHub's own origin; everything else keeps the API's
    blanket "never framed".
    """
    content_type = guess_content_type(name)
    pdf = inline and content_type == "application/pdf"
    media = inline and content_type.startswith(_INLINE_PREFIXES)
    if pdf:
        csp = "default-src 'none'; object-src 'self'; frame-ancestors 'self'"
        frame = "SAMEORIGIN"
    else:
        csp = "default-src 'none'; sandbox; frame-ancestors 'none'"
        frame = "DENY"
    return {
        "Content-Security-Policy": csp,
        "X-Frame-Options": frame,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-cache" if media else "private, no-store",
        "Accept-Ranges": "bytes",
    }
