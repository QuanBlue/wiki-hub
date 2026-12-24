"""Talking SMB to a NAS: listing folders, reading metadata, streaming file bytes.

``smbprotocol`` is synchronous, so every call runs in a worker thread and file
bodies are pulled one chunk per thread hop - a multi-gigabyte video never sits
in memory.

**Session isolation.** ``smbclient`` reuses an authenticated session for any
later call that names the same *username* on the same server, without looking
at the password. With one shared pool, a second person typing the same
username and a wrong password would ride on the first person's session. Each
connection therefore gets its own pool, keyed by the WikiHub connection *and*
a fingerprint of its credentials, so a changed or different password can never
reuse a session it did not authenticate itself.
"""

from __future__ import annotations

import asyncio
import hashlib
import stat as stat_module
import threading
import time
from collections.abc import AsyncIterator, Iterator
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol

from app.core.config import settings
from app.core.exceptions import ValidationError
from app.core.logging import get_logger
from app.modules.nas.paths import is_hidden, join, name_of, unc_path

logger = get_logger(__name__)

#: First read is small so HTTP headers and video range probes return fast.
FIRST_CHUNK_SIZE = 64 * 1024
CHUNK_SIZE = 256 * 1024
#: Close pooled SMB connections nobody has used for this long.
_IDLE_SECONDS = 600
#: A folder with more entries than this is cut off (and says so).
MAX_LISTING = 5000


class NasError(Exception):
    """A NAS operation failed in a way the person can act on."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True, slots=True)
class NasTarget:
    """Everything needed to reach one share, with the address already vetted."""

    key: str
    server: str
    port: int
    share: str
    base_path: str
    username: str
    password: str
    domain: str = ""
    encrypt: bool = False

    @property
    def login(self) -> str:
        return f"{self.domain}\\{self.username}" if self.domain else self.username

    def fingerprint(self) -> str:
        material = "\x00".join(
            (
                self.key,
                self.server,
                str(self.port),
                self.login,
                self.password,
                "1" if self.encrypt else "0",
            )
        )
        return hashlib.sha256(material.encode()).hexdigest()

    def unc(self, relative: str = "") -> str:
        return unc_path(self.server, self.share, self.base_path, relative)


@dataclass(frozen=True, slots=True)
class NasEntry:
    name: str
    #: Relative to the connection root, normalised.
    path: str
    is_dir: bool
    size: int
    modified_at: datetime | None


@dataclass(frozen=True, slots=True)
class NasListing:
    entries: list[NasEntry]
    truncated: bool


class NasBackend(Protocol):
    """What the services need from a NAS; swapped for a fake in tests."""

    async def check(self, target: NasTarget) -> None: ...

    async def list_dir(self, target: NasTarget, path: str) -> NasListing: ...

    async def stat(self, target: NasTarget, path: str) -> NasEntry: ...

    def read(
        self, target: NasTarget, path: str, start: int = 0, end: int | None = None
    ) -> AsyncIterator[bytes]: ...


#: ``FILE_ATTRIBUTE_DIRECTORY`` from MS-FSCC.
_ATTRIBUTE_DIRECTORY = 0x10


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def _timestamp(value: float | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromtimestamp(value, tz=UTC)
    except (OverflowError, OSError, ValueError):
        return None


_MESSAGES = {
    "not_found": "The file or folder no longer exists on the NAS.",
    "access_denied": "This NAS account may not open that item.",
    "not_a_directory": "That item is a file, not a folder.",
    "is_a_directory": "That item is a folder, not a file.",
    "busy": "The file is locked by another program on the NAS.",
    "share_not_found": "The NAS has no shared folder with that name.",
    "auth_failed": "The NAS rejected the username or password.",
}


def _translate(exc: BaseException) -> NasError:
    """Map smbprotocol's many exceptions onto a handful of actionable codes."""
    from smbprotocol import exceptions as smb_exc
    from smbprotocol.header import NtStatus

    if isinstance(exc, NasError):
        return exc
    if isinstance(exc, smb_exc.SMBOSError):
        # smbclient's high-level calls wrap the raw response errors in an
        # OSError subclass that only carries the NT status code.
        by_status = {
            NtStatus.STATUS_OBJECT_NAME_NOT_FOUND: "not_found",
            NtStatus.STATUS_OBJECT_PATH_NOT_FOUND: "not_found",
            NtStatus.STATUS_NOT_FOUND: "not_found",
            NtStatus.STATUS_NO_SUCH_FILE: "not_found",
            NtStatus.STATUS_ACCESS_DENIED: "access_denied",
            NtStatus.STATUS_PRIVILEGE_NOT_HELD: "access_denied",
            NtStatus.STATUS_NOT_A_DIRECTORY: "not_a_directory",
            NtStatus.STATUS_FILE_IS_A_DIRECTORY: "is_a_directory",
            NtStatus.STATUS_SHARING_VIOLATION: "busy",
            NtStatus.STATUS_BAD_NETWORK_NAME: "share_not_found",
            NtStatus.STATUS_LOGON_FAILURE: "auth_failed",
        }
        code = by_status.get(exc.ntstatus)
        if code is not None:
            return NasError(code, _MESSAGES[code])
        return NasError("failed", "The NAS returned an unexpected error.")
    if isinstance(
        exc, smb_exc.LogonFailure | smb_exc.WrongPassword | smb_exc.SMBAuthenticationError
    ):
        return NasError("auth_failed", "The NAS rejected the username or password.")
    if isinstance(exc, smb_exc.PasswordExpired):
        return NasError("auth_failed", "The NAS password has expired; change it on the NAS first.")
    if isinstance(exc, smb_exc.BadNetworkName):
        return NasError("share_not_found", "The NAS has no shared folder with that name.")
    if isinstance(exc, smb_exc.AccessDenied):
        return NasError("access_denied", "This NAS account may not open that item.")
    if isinstance(
        exc,
        smb_exc.ObjectNameNotFound
        | smb_exc.ObjectPathNotFound
        | smb_exc.NoSuchFile
        | FileNotFoundError,
    ):
        return NasError("not_found", "The file or folder no longer exists on the NAS.")
    if isinstance(exc, smb_exc.StatusNotADirectory | NotADirectoryError):
        return NasError("not_a_directory", "That item is a file, not a folder.")
    if isinstance(exc, smb_exc.FileIsADirectory | IsADirectoryError):
        return NasError("is_a_directory", "That item is a folder, not a file.")
    if isinstance(exc, smb_exc.SharingViolation):
        return NasError("busy", "The file is locked by another program on the NAS.")
    if isinstance(exc, PermissionError):
        return NasError("access_denied", "This NAS account may not open that item.")
    if isinstance(
        exc, smb_exc.SMBConnectionClosed | TimeoutError | ConnectionError | OSError | ValueError
    ):
        return NasError(
            "unreachable",
            "The NAS could not be reached. Check that it is on and on the same network or VPN.",
        )
    return NasError("failed", "The NAS returned an unexpected error.")


class _Pool:
    """One ``smbclient`` connection cache per (connection, credentials)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._caches: dict[str, dict[str, Any]] = {}
        self._used: dict[str, float] = {}
        #: Latest fingerprint per WikiHub connection, to drop superseded pools.
        self._current: dict[str, str] = {}

    def cache_for(self, target: NasTarget) -> dict[str, Any]:
        fingerprint = target.fingerprint()
        stale: list[dict[str, Any]] = []
        with self._lock:
            previous = self._current.get(target.key)
            if previous and previous != fingerprint and previous in self._caches:
                stale.append(self._caches.pop(previous))
                self._used.pop(previous, None)
            self._current[target.key] = fingerprint
            now = time.monotonic()
            for key, used in list(self._used.items()):
                if key != fingerprint and now - used > _IDLE_SECONDS:
                    stale.append(self._caches.pop(key))
                    self._used.pop(key, None)
            cache = self._caches.setdefault(fingerprint, {})
            self._used[fingerprint] = now
        for old in stale:
            _close(old)
        return cache

    def touch(self, target: NasTarget) -> None:
        """Mark the connection as in use, so a long read is not closed as idle."""
        with self._lock:
            if target.fingerprint() in self._used:
                self._used[target.fingerprint()] = time.monotonic()

    def forget(self, target: NasTarget) -> None:
        with self._lock:
            cache = self._caches.pop(target.fingerprint(), None)
            self._used.pop(target.fingerprint(), None)
        if cache is not None:
            _close(cache)


def _close(cache: dict[str, Any]) -> None:
    import smbclient

    try:
        smbclient.reset_connection_cache(fail_on_error=False, connection_cache=cache)
    except Exception:  # noqa: BLE001 - closing a dead connection must never fail a request
        logger.debug("nas.pool_close_failed")


_pool = _Pool()


class SmbBackend:
    """The real thing: SMB 2/3 through ``smbprotocol``."""

    def _session(self, target: NasTarget) -> dict[str, Any]:
        import smbclient

        cache = _pool.cache_for(target)
        # Every smbclient call re-resolves its session from these: the UNC path
        # carries no port, so leaving ``port`` out silently falls back to 445.
        kwargs: dict[str, Any] = {
            "username": target.login,
            "password": target.password,
            "port": target.port,
            "connection_timeout": settings.nas_connect_timeout_seconds,
            "connection_cache": cache,
            "auth_protocol": "ntlm",
        }
        try:
            smbclient.register_session(
                target.server, encrypt=True if target.encrypt else None, **kwargs
            )
        except Exception as exc:
            _pool.forget(target)
            raise _translate(exc) from exc
        return kwargs

    def _check_sync(self, target: NasTarget) -> None:
        import smbclient

        kwargs = self._session(target)
        try:
            info = smbclient.stat(target.unc(), **kwargs)
        except Exception as exc:
            error = _translate(exc)
            if error.code == "not_found":
                # Samba answers a missing *share* with a plain "not found" too.
                error = NasError(
                    "share_not_found",
                    "The shared folder or starting folder was not found on the NAS.",
                )
            raise error from exc
        if not stat_module.S_ISDIR(info.st_mode):
            raise NasError("not_a_directory", "The starting folder is a file, not a folder.")

    def _list_sync(self, target: NasTarget, path: str) -> NasListing:
        import smbclient

        kwargs = self._session(target)
        entries: list[NasEntry] = []
        truncated = False
        try:
            for entry in smbclient.scandir(target.unc(path), **kwargs):
                if entry.name in (".", "..") or is_hidden(entry.name):
                    continue
                if len(entries) >= MAX_LISTING:
                    truncated = True
                    break
                try:
                    child = join(path, entry.name)
                except ValidationError:
                    # A name WikiHub could never address again (e.g. one with
                    # ':'); listing it would only produce a dead link.
                    continue
                # Read the directory record directly: ``entry.stat()`` and
                # ``entry.is_dir()`` may open a fresh session that forgets the
                # connection's port and credentials.
                info = entry.smb_info
                is_dir = bool(info.file_attributes & _ATTRIBUTE_DIRECTORY)
                entries.append(
                    NasEntry(
                        name=entry.name,
                        path=child,
                        is_dir=is_dir,
                        size=0 if is_dir else int(info.end_of_file),
                        modified_at=_aware(info.last_write_time),
                    )
                )
        except Exception as exc:
            raise _translate(exc) from exc
        entries.sort(key=lambda item: (not item.is_dir, item.name.lower()))
        return NasListing(entries=entries, truncated=truncated)

    def _stat_sync(self, target: NasTarget, path: str) -> NasEntry:
        import smbclient

        kwargs = self._session(target)
        try:
            info = smbclient.stat(target.unc(path), **kwargs)
        except Exception as exc:
            raise _translate(exc) from exc
        is_dir = stat_module.S_ISDIR(info.st_mode)
        return NasEntry(
            name=name_of(path) or target.share,
            path=path,
            is_dir=is_dir,
            size=0 if is_dir else int(info.st_size),
            modified_at=_timestamp(info.st_mtime),
        )

    def _open_sync(self, target: NasTarget, path: str, start: int) -> Any:
        import smbclient

        kwargs = self._session(target)
        try:
            handle = smbclient.open_file(target.unc(path), mode="rb", share_access="rw", **kwargs)
            if start:
                handle.seek(start)
        except Exception as exc:
            raise _translate(exc) from exc
        return handle

    async def check(self, target: NasTarget) -> None:
        await asyncio.to_thread(self._check_sync, target)

    async def list_dir(self, target: NasTarget, path: str) -> NasListing:
        return await asyncio.to_thread(self._list_sync, target, path)

    async def stat(self, target: NasTarget, path: str) -> NasEntry:
        return await asyncio.to_thread(self._stat_sync, target, path)

    async def read(
        self, target: NasTarget, path: str, start: int = 0, end: int | None = None
    ) -> AsyncIterator[bytes]:
        handle = await asyncio.to_thread(self._open_sync, target, path, start)
        remaining = None if end is None else end - start + 1
        first_read = True
        try:
            while remaining is None or remaining > 0:
                target_size = FIRST_CHUNK_SIZE if first_read else CHUNK_SIZE
                first_read = False
                size = target_size if remaining is None else min(target_size, remaining)
                try:
                    chunk: bytes = await asyncio.to_thread(handle.read, size)
                except Exception as exc:
                    raise _translate(exc) from exc
                _pool.touch(target)
                if not chunk:
                    break
                if remaining is not None:
                    remaining -= len(chunk)
                yield chunk
        finally:
            await asyncio.to_thread(_quiet_close, handle)


def _quiet_close(handle: Any) -> None:
    try:
        handle.close()
    except Exception:  # noqa: BLE001 - the response is already finished either way
        logger.debug("nas.file_close_failed")


def iter_bytes(data: bytes, start: int = 0, end: int | None = None) -> Iterator[bytes]:
    """Chunk an in-memory body the way ``SmbBackend.read`` does (used by fakes)."""
    stop = len(data) if end is None else end + 1
    for offset in range(start, stop, CHUNK_SIZE):
        yield data[offset : min(offset + CHUNK_SIZE, stop)]


_backend: NasBackend = SmbBackend()


def get_backend() -> NasBackend:
    return _backend


def set_backend(backend: NasBackend) -> None:
    """Swap the NAS implementation (tests only)."""
    global _backend
    _backend = backend
