"""The SMB client against a fake ``smbclient``: what it asks the NAS for, what it
hides, and how every way a NAS can fail reaches people as something to act on."""

from __future__ import annotations

import io
import stat as stat_module
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any

import pytest
import smbclient
from smbprotocol import exceptions as smb_exc
from smbprotocol.header import NtStatus

from app.modules.nas import client as nas_client
from app.modules.nas.client import NasError, NasTarget, SmbBackend

_MTIME = datetime(2026, 12, 1, 8, 30, tzinfo=UTC)
_ROOT = "\\\\10.0.0.5\\Data\\Team"


def _target(**overrides: Any) -> NasTarget:
    values: dict[str, Any] = {
        "key": "conn-1",
        "server": "10.0.0.5",
        "port": 1445,
        "share": "Data",
        "base_path": "Team",
        "username": "me",
        "password": "nas-secret",
        **overrides,
    }
    return NasTarget(**values)


class _Handle(io.BytesIO):
    """An open remote file that remembers the size of every read."""

    def __init__(self, data: bytes) -> None:
        super().__init__(data)
        self.read_sizes: list[int] = []
        self.read_error: Exception | None = None
        self.close_error: Exception | None = None

    def read(self, size: int | None = -1, /) -> bytes:
        self.read_sizes.append(size or 0)
        if self.read_error is not None:
            raise self.read_error
        return super().read(size)

    def close(self) -> None:
        super().close()
        if self.close_error is not None:
            raise self.close_error


class FakeSmb:
    """Stands in for the ``smbclient`` module functions the backend calls."""

    def __init__(self) -> None:
        self.logins: list[tuple[str, dict[str, Any]]] = []
        self.calls: list[tuple[str, str, dict[str, Any]]] = []
        self.closed_caches: list[dict[str, Any]] = []
        self.login_error: Exception | None = None
        self.error: Exception | None = None
        self.close_error: Exception | None = None
        self.info = SimpleNamespace(
            st_mode=stat_module.S_IFREG, st_size=7, st_mtime=_MTIME.timestamp()
        )
        self.records: list[SimpleNamespace] = []
        self.handle = _Handle(b"")

    def register_session(self, server: str, **kwargs: Any) -> None:
        self.logins.append((server, kwargs))
        if self.login_error is not None:
            raise self.login_error

    def _call(self, name: str, unc: str, kwargs: dict[str, Any]) -> None:
        self.calls.append((name, unc, kwargs))
        if self.error is not None:
            raise self.error

    def stat(self, unc: str, **kwargs: Any) -> SimpleNamespace:
        self._call("stat", unc, kwargs)
        return self.info

    def scandir(self, unc: str, **kwargs: Any) -> Iterator[SimpleNamespace]:
        self._call("scandir", unc, kwargs)
        yield from self.records

    def open_file(self, unc: str, **kwargs: Any) -> _Handle:
        self._call("open_file", unc, kwargs)
        return self.handle

    def reset_connection_cache(
        self, *, fail_on_error: bool, connection_cache: dict[str, Any]
    ) -> None:
        self.closed_caches.append(connection_cache)
        if self.close_error is not None:
            raise self.close_error


def _record(name: str, *, is_dir: bool = False, size: int = 0, mtime: Any = _MTIME) -> Any:
    return SimpleNamespace(
        name=name,
        smb_info=SimpleNamespace(
            file_attributes=0x10 if is_dir else 0x20, end_of_file=size, last_write_time=mtime
        ),
    )


@pytest.fixture
def smb(monkeypatch: pytest.MonkeyPatch) -> FakeSmb:
    fake = FakeSmb()
    for name in ("register_session", "stat", "scandir", "open_file", "reset_connection_cache"):
        monkeypatch.setattr(smbclient, name, getattr(fake, name))
    monkeypatch.setattr(nas_client, "_pool", nas_client._Pool())
    return fake


class TestSession:
    async def test_every_call_carries_the_connections_own_credentials(self, smb: FakeSmb) -> None:
        await SmbBackend().stat(_target(domain="CORP", encrypt=True), "a.txt")

        ((server, login),) = smb.logins
        assert server == "10.0.0.5"
        assert login["encrypt"] is True
        assert login["username"] == "CORP\\me"
        ((_, unc, kwargs),) = smb.calls
        assert unc == f"{_ROOT}\\a.txt"
        assert (kwargs["username"], kwargs["password"], kwargs["port"]) == (
            "CORP\\me",
            "nas-secret",
            1445,
        )
        assert kwargs["connection_cache"] is login["connection_cache"]

    async def test_encryption_is_left_to_the_nas_unless_required(self, smb: FakeSmb) -> None:
        await SmbBackend().stat(_target(), "a.txt")
        assert smb.logins[0][1]["encrypt"] is None
        assert smb.logins[0][1]["username"] == "me"

    async def test_a_failed_login_is_not_kept_for_the_next_try(self, smb: FakeSmb) -> None:
        smb.login_error = smb_exc.LogonFailure()
        with pytest.raises(NasError) as caught:
            await SmbBackend().stat(_target(), "a.txt")
        assert caught.value.code == "auth_failed"
        assert smb.calls == []
        rejected = smb.logins[0][1]["connection_cache"]
        assert any(cache is rejected for cache in smb.closed_caches)

        smb.login_error = None
        await SmbBackend().stat(_target(), "a.txt")
        assert smb.logins[1][1]["connection_cache"] is not rejected


class TestPool:
    def test_forgetting_an_unknown_target_closes_nothing(self, smb: FakeSmb) -> None:
        nas_client._Pool().forget(_target())
        assert smb.closed_caches == []

    def test_unused_connections_are_closed_and_recent_ones_kept(
        self, smb: FakeSmb, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        clock = SimpleNamespace(now=1000.0)
        monkeypatch.setattr(nas_client, "time", SimpleNamespace(monotonic=lambda: clock.now))
        pool = nas_client._Pool()
        old = pool.cache_for(_target(key="old"))
        old["marker"] = "old"
        clock.now += nas_client._IDLE_SECONDS - 1
        recent = pool.cache_for(_target(key="recent"))
        recent["marker"] = "recent"
        assert smb.closed_caches == []

        clock.now += 2
        pool.cache_for(_target(key="new"))
        assert smb.closed_caches == [{"marker": "old"}]
        assert pool.cache_for(_target(key="recent")) is recent
        assert pool.cache_for(_target(key="old")) is not old

    def test_a_dead_connection_that_will_not_close_does_not_fail_the_request(
        self, smb: FakeSmb
    ) -> None:
        smb.close_error = OSError("already gone")
        pool = nas_client._Pool()
        first = pool.cache_for(_target(password="one"))
        second = pool.cache_for(_target(password="two"))
        assert second is not first
        assert len(smb.closed_caches) == 1


class TestCheck:
    async def test_a_folder_passes(self, smb: FakeSmb) -> None:
        smb.info.st_mode = stat_module.S_IFDIR
        await SmbBackend().check(_target())
        assert smb.calls[0][:2] == ("stat", _ROOT)

    async def test_a_file_is_not_a_starting_folder(self, smb: FakeSmb) -> None:
        with pytest.raises(NasError) as caught:
            await SmbBackend().check(_target())
        assert caught.value.code == "not_a_directory"

    async def test_a_missing_share_is_named_as_such(self, smb: FakeSmb) -> None:
        smb.error = smb_exc.SMBOSError(NtStatus.STATUS_OBJECT_NAME_NOT_FOUND, _ROOT)
        with pytest.raises(NasError) as caught:
            await SmbBackend().check(_target())
        assert caught.value.code == "share_not_found"

    async def test_other_failures_keep_their_reason(self, smb: FakeSmb) -> None:
        smb.error = smb_exc.AccessDenied()
        with pytest.raises(NasError) as caught:
            await SmbBackend().check(_target())
        assert caught.value.code == "access_denied"


class TestListing:
    async def test_folders_first_without_housekeeping_or_unaddressable_names(
        self, smb: FakeSmb
    ) -> None:
        smb.records = [
            _record("."),
            _record(".."),
            _record("@eaDir", is_dir=True),
            _record("Thumbs.db"),
            _record("bad:name"),
            _record("zeta.txt", size=12, mtime=datetime(2026, 12, 1, 8, 30)),
            _record("Alpha.txt", size=3, mtime=None),
            _record("Reports", is_dir=True, size=4096),
        ]
        listing = await SmbBackend().list_dir(_target(), "2026")

        assert smb.calls[0][:2] == ("scandir", f"{_ROOT}\\2026")
        assert [(e.name, e.path, e.is_dir, e.size) for e in listing.entries] == [
            ("Reports", "2026/Reports", True, 0),
            ("Alpha.txt", "2026/Alpha.txt", False, 3),
            ("zeta.txt", "2026/zeta.txt", False, 12),
        ]
        assert [e.modified_at for e in listing.entries] == [_MTIME, None, _MTIME]
        assert listing.truncated is False

    async def test_a_time_zone_from_the_nas_is_respected(self, smb: FakeSmb) -> None:
        local = datetime(2026, 12, 1, 15, 30, tzinfo=timezone(timedelta(hours=7)))
        smb.records = [_record("a.txt", mtime=local)]
        listing = await SmbBackend().list_dir(_target(), "")
        assert listing.entries[0].modified_at == _MTIME

    async def test_a_huge_folder_is_cut_off_and_says_so(
        self, smb: FakeSmb, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(nas_client, "MAX_LISTING", 2)
        smb.records = [_record(f"{i}.txt") for i in range(3)]
        listing = await SmbBackend().list_dir(_target(), "")
        assert [e.name for e in listing.entries] == ["0.txt", "1.txt"]
        assert listing.truncated is True

    async def test_listing_a_file_fails_clearly(self, smb: FakeSmb) -> None:
        smb.error = smb_exc.SMBOSError(NtStatus.STATUS_NOT_A_DIRECTORY, _ROOT)
        with pytest.raises(NasError) as caught:
            await SmbBackend().list_dir(_target(), "a.txt")
        assert caught.value.code == "not_a_directory"


class TestStat:
    async def test_a_file(self, smb: FakeSmb) -> None:
        entry = await SmbBackend().stat(_target(), "Reports/q3.pdf")
        assert (entry.name, entry.path, entry.is_dir, entry.size, entry.modified_at) == (
            "q3.pdf",
            "Reports/q3.pdf",
            False,
            7,
            _MTIME,
        )

    async def test_the_root_goes_by_the_shares_name(self, smb: FakeSmb) -> None:
        smb.info.st_mode = stat_module.S_IFDIR
        entry = await SmbBackend().stat(_target(), "")
        assert (entry.name, entry.path, entry.is_dir, entry.size) == ("Data", "", True, 0)

    @pytest.mark.parametrize("mtime", [0, 1e20])
    async def test_a_missing_or_nonsense_time_is_unknown(self, smb: FakeSmb, mtime: float) -> None:
        smb.info.st_mtime = mtime
        assert (await SmbBackend().stat(_target(), "a.txt")).modified_at is None

    @pytest.mark.parametrize(
        ("raised", "code"),
        [
            (smb_exc.LogonFailure(), "auth_failed"),
            (smb_exc.WrongPassword(), "auth_failed"),
            (smb_exc.SMBAuthenticationError("no"), "auth_failed"),
            (smb_exc.PasswordExpired(), "auth_failed"),
            (smb_exc.BadNetworkName(), "share_not_found"),
            (smb_exc.AccessDenied(), "access_denied"),
            (PermissionError("no"), "access_denied"),
            (smb_exc.ObjectNameNotFound(), "not_found"),
            (smb_exc.ObjectPathNotFound(), "not_found"),
            (smb_exc.NoSuchFile(), "not_found"),
            (FileNotFoundError("no"), "not_found"),
            (smb_exc.StatusNotADirectory(), "not_a_directory"),
            (NotADirectoryError("no"), "not_a_directory"),
            (smb_exc.FileIsADirectory(), "is_a_directory"),
            (IsADirectoryError("no"), "is_a_directory"),
            (smb_exc.SharingViolation(), "busy"),
            (smb_exc.SMBConnectionClosed("bye"), "unreachable"),
            (TimeoutError(), "unreachable"),
            (ConnectionRefusedError(), "unreachable"),
            (ValueError("Failed to connect to '10.0.0.5:445'"), "unreachable"),
            (RuntimeError("bug"), "failed"),
            (smb_exc.SMBOSError(NtStatus.STATUS_NO_SUCH_FILE, "x"), "not_found"),
            (smb_exc.SMBOSError(NtStatus.STATUS_PRIVILEGE_NOT_HELD, "x"), "access_denied"),
            (smb_exc.SMBOSError(NtStatus.STATUS_FILE_IS_A_DIRECTORY, "x"), "is_a_directory"),
            (smb_exc.SMBOSError(NtStatus.STATUS_SHARING_VIOLATION, "x"), "busy"),
            (smb_exc.SMBOSError(NtStatus.STATUS_BAD_NETWORK_NAME, "x"), "share_not_found"),
            (smb_exc.SMBOSError(NtStatus.STATUS_LOGON_FAILURE, "x"), "auth_failed"),
            (smb_exc.SMBOSError(NtStatus.STATUS_DIRECTORY_NOT_EMPTY, "x"), "failed"),
            (NasError("busy", "Locked."), "busy"),
        ],
        ids=lambda value: value if isinstance(value, str) else type(value).__name__,
    )
    async def test_every_failure_becomes_an_actionable_code(
        self, smb: FakeSmb, raised: Exception, code: str
    ) -> None:
        smb.error = raised
        with pytest.raises(NasError) as caught:
            await SmbBackend().stat(_target(), "a.txt")
        assert caught.value.code == code
        assert "nas-secret" not in caught.value.message

    async def test_an_expired_password_says_where_to_change_it(self, smb: FakeSmb) -> None:
        smb.login_error = smb_exc.PasswordExpired()
        with pytest.raises(NasError, match="expired; change it on the NAS"):
            await SmbBackend().stat(_target(), "a.txt")


class TestRead:
    async def test_a_long_read_is_not_closed_as_idle(
        self, smb: FakeSmb, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        clock = SimpleNamespace(now=1000.0)
        monkeypatch.setattr(nas_client, "time", SimpleNamespace(monotonic=lambda: clock.now))
        monkeypatch.setattr(nas_client, "_pool", nas_client._Pool())
        smb.handle = _Handle(b"x" * 2_000_000)
        backend = SmbBackend()
        chunks = backend.read(_target(key="big"), "v.mp4")
        await anext(chunks)
        clock.now += nas_client._IDLE_SECONDS - 1
        await anext(chunks)
        clock.now += 2  # past the limit since it was opened, not since it was read
        await backend.stat(_target(key="other"), "a.txt")
        assert smb.closed_caches == []

        clock.now += nas_client._IDLE_SECONDS
        await backend.stat(_target(key="other"), "a.txt")
        assert len(smb.closed_caches) == 1
        # Already closed: finishing the read must not bring it back to life.
        await anext(chunks)
        await backend.stat(_target(key="other"), "a.txt")
        assert len(smb.closed_caches) == 1
        await chunks.aclose()  # type: ignore[attr-defined]

    async def _read(self, start: int = 0, end: int | None = None) -> bytes:
        return b"".join([c async for c in SmbBackend().read(_target(), "v.mp4", start, end)])

    async def test_a_whole_file_in_growing_chunks(self, smb: FakeSmb) -> None:
        data = bytes(range(256)) * 2048  # 512 KiB
        smb.handle = _Handle(data)
        assert await self._read() == data
        # A small first read answers quickly; the rest goes in bigger pieces.
        assert smb.handle.read_sizes[0] == nas_client.FIRST_CHUNK_SIZE
        assert set(smb.handle.read_sizes[1:]) == {nas_client.CHUNK_SIZE}
        assert smb.handle.closed
        name, unc, kwargs = smb.calls[0]
        assert (name, unc) == ("open_file", f"{_ROOT}\\v.mp4")
        # Reading must not lock the file for people working on the NAS.
        assert (kwargs["mode"], kwargs["share_access"]) == ("rb", "rw")

    async def test_a_range_reads_only_what_was_asked(self, smb: FakeSmb) -> None:
        smb.handle = _Handle(b"0123456789")
        assert await self._read(2, 5) == b"2345"
        assert smb.handle.read_sizes == [4]
        assert smb.handle.closed

    async def test_a_file_that_shrank_ends_early(self, smb: FakeSmb) -> None:
        smb.handle = _Handle(b"0123")
        assert await self._read(0, 9) == b"0123"
        assert smb.handle.closed

    async def test_a_locked_file_cannot_be_opened(self, smb: FakeSmb) -> None:
        smb.error = smb_exc.SMBOSError(NtStatus.STATUS_SHARING_VIOLATION, "x")
        with pytest.raises(NasError) as caught:
            await self._read()
        assert caught.value.code == "busy"

    async def test_losing_the_nas_halfway_still_closes_the_file(self, smb: FakeSmb) -> None:
        smb.handle = _Handle(b"0123")
        smb.handle.read_error = smb_exc.SMBConnectionClosed("bye")
        smb.handle.close_error = smb_exc.SMBConnectionClosed("bye")
        with pytest.raises(NasError) as caught:
            await self._read()
        assert caught.value.code == "unreachable"
        assert smb.handle.closed
