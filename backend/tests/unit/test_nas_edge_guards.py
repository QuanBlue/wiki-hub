"""The rarer NAS guard cases: over-long paths, tricky addresses, unreadable
saved passwords and odd ``Range`` headers."""

from __future__ import annotations

import asyncio
import socket
from typing import Any

import pytest
from cryptography.fernet import Fernet

from app.api.v1.nas import _is_open_ended_range
from app.core.config import settings
from app.core.exceptions import ValidationError
from app.modules.nas.content import is_office, response_type
from app.modules.nas.crypto import CredentialUnreadableError, decrypt_password, encrypt_password
from app.modules.nas.hosts import build_allowlist, parse_entry, resolve_allowed
from app.modules.nas.paths import is_hidden, normalize, unc_path


class TestPaths:
    def test_length_limits(self) -> None:
        assert normalize("a" * 255) == "a" * 255
        for too_long in ("a" * 256, "/".join(["a" * 200] * 11)):
            with pytest.raises(ValidationError, match="too long"):
                normalize(too_long)

    def test_the_share_itself_has_no_trailing_separator(self) -> None:
        assert unc_path("10.0.0.5", "Data", "", "") == "\\\\10.0.0.5\\Data"

    def test_housekeeping_folders_are_hidden_in_any_case(self) -> None:
        assert is_hidden("@eaDir") and is_hidden("$RECYCLE.BIN")
        assert not is_hidden("Recycling")


class TestHosts:
    @pytest.fixture
    def dns(self, monkeypatch: pytest.MonkeyPatch) -> dict[str, list[str]]:
        """Name -> addresses; anything else does not resolve."""
        known: dict[str, list[str]] = {}

        async def getaddrinfo(host: str, port: Any, **_: Any) -> list[tuple[Any, ...]]:
            if host not in known:
                raise socket.gaierror(socket.EAI_NONAME, "unknown")
            return [(0, 0, 0, "", (address, 0)) for address in known[host]]

        # Tests run inside this loop, which is the one the resolver asks.
        monkeypatch.setattr(
            asyncio.BaseEventLoop, "getaddrinfo", lambda _, h, p, **k: getaddrinfo(h, p, **k)
        )
        return known

    def test_an_exact_name_allows_only_itself(self) -> None:
        allow = build_allowlist(["nas.corp.lan"])
        assert allow.allows_name("NAS.corp.lan.")
        assert not allow.allows_name("other.corp.lan")

    def test_a_blank_entry_is_refused(self) -> None:
        with pytest.raises(ValidationError) as caught:
            parse_entry("   ")
        assert caught.value.code == "nas_allowlist_invalid"

    async def test_loopback_dressed_up_as_ipv6_is_refused(self) -> None:
        with pytest.raises(ValidationError) as caught:
            await resolve_allowed("::ffff:127.0.0.1", build_allowlist(["::ffff:0:0/96"]))
        assert caught.value.code == "nas_host_not_allowed"

    async def test_an_unknown_name(self, dns: dict[str, list[str]]) -> None:
        with pytest.raises(ValidationError) as caught:
            await resolve_allowed("nas.corp.lan", build_allowlist(["*.corp.lan"]))
        assert caught.value.code == "nas_host_unresolved"

    async def test_a_name_connects_to_its_checked_ipv4_address(
        self, dns: dict[str, list[str]]
    ) -> None:
        dns["nas.corp.lan"] = ["fd00::5%eth0", "10.0.0.5", "10.0.0.5"]
        allow = build_allowlist(["nas.corp.lan"])
        assert await resolve_allowed("nas.corp.lan", allow) == "10.0.0.5"

    async def test_one_forbidden_address_spoils_the_name(self, dns: dict[str, list[str]]) -> None:
        dns["nas.corp.lan"] = ["10.0.0.5", "127.0.0.1"]
        with pytest.raises(ValidationError) as caught:
            await resolve_allowed("nas.corp.lan", build_allowlist(["nas.corp.lan"]))
        assert caught.value.code == "nas_host_not_allowed"


class TestSavedPasswords:
    def test_a_configured_key_is_used_instead_of_the_derived_one(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        with_secret_key = encrypt_password("nas-secret")
        key = Fernet.generate_key()
        monkeypatch.setattr(settings, "nas_encryption_key", key.decode())
        stored = encrypt_password("nas-secret")
        assert Fernet(key).decrypt(stored.removeprefix("v1:").encode()) == b"nas-secret"
        assert decrypt_password(stored) == "nas-secret"
        # Passwords saved before the key changed must be entered again.
        with pytest.raises(CredentialUnreadableError, match="enter it again"):
            decrypt_password(with_secret_key)

    def test_a_value_that_is_not_ours(self) -> None:
        with pytest.raises(CredentialUnreadableError, match="format"):
            decrypt_password("nas-secret")


def test_inline_media_keeps_its_real_type() -> None:
    assert response_type("cat.png", inline=True) == "image/png"
    assert response_type("song.flac", inline=True) == "audio/flac"


def test_office_documents_are_recognised_by_extension() -> None:
    assert is_office("Budget.XLSX")
    assert not is_office("budget.pdf") and not is_office("docx")


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        ("bytes=0-", True),
        (" Bytes=100- ", True),
        ("bytes=0-99", False),
        ("bytes=-500", False),
        ("bytes=0-,5-", False),
        ("items=0-", False),
        ("", False),
        (None, False),
    ],
)
def test_only_a_range_without_an_end_is_open_ended(header: str | None, expected: bool) -> None:
    assert _is_open_ended_range(header) is expected
