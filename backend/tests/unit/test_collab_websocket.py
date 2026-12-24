"""Unit tests for the collaborative editing WebSocket & REST routes."""

from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import pycrdt
import pytest
from starlette.websockets import WebSocketDisconnect

from app.api.v1 import collab
from app.core.exceptions import PermissionDeniedError
from app.models.space import SpaceStatus
from app.modules.collab.protocol import (
    encode_control,
    encode_sync_update,
)
from app.modules.collab.room import MAX_COLLAB_FRAME_BYTES, CollabHub


def _ws(*, token: str | None = "token", frames: list[dict[str, object] | Exception] | None = None):
    return SimpleNamespace(
        cookies={"wikihub_access": token} if token else {},
        query_params={},
        close=AsyncMock(),
        accept=AsyncMock(),
        send_bytes=AsyncMock(),
        receive=AsyncMock(side_effect=frames or [{"type": "websocket.disconnect"}]),
    )


def _deps(*, collab_enabled: bool = True, can_edit: bool = True, active_space: bool = True):
    session = Mock()
    user = SimpleNamespace(
        id=uuid.uuid4(),
        username="alice",
        full_name="Alice",
        avatar_url=None,
    )
    space = SimpleNamespace(
        id=uuid.uuid4(),
        key="ENG",
        status=SpaceStatus.active if active_space else SpaceStatus.archived,
    )
    page = SimpleNamespace(
        id=uuid.uuid4(),
        title="Runbook",
        content="<p>Hello</p>",
        content_format="html",
        updated_at=datetime.now(UTC),
    )

    @asynccontextmanager
    async def session_context():
        yield session

    def session_factory():
        return session_context()

    return user, space, page, session_factory, collab_enabled, can_edit


@pytest.mark.asyncio
async def test_collab_ws_rejects_unauthenticated_and_invalid() -> None:
    ws_missing = _ws(token=None)
    await collab.collab_websocket(ws_missing, "ENG", "runbook")
    ws_missing.close.assert_awaited_once_with(code=4401, reason="authentication_required")

    ws_bad_tok = _ws()
    with patch.object(collab, "decode_token_identity", side_effect=ValueError("bad")):
        await collab.collab_websocket(ws_bad_tok, "ENG", "runbook")
    ws_bad_tok.close.assert_awaited_once_with(code=4401, reason="invalid_token")


@pytest.mark.asyncio
async def test_collab_ws_rejects_impersonation_disabled_and_denied() -> None:
    user, _space, _page, factory, _, _ = _deps()

    # Impersonation blocked
    ws_imp = _ws()
    imp_identity = SimpleNamespace(subject=user.id, jti="jti", impersonator=uuid.uuid4())
    with (
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=imp_identity),
    ):
        await collab.collab_websocket(ws_imp, "ENG", "runbook")
    ws_imp.close.assert_awaited_once_with(code=4403, reason="impersonation_not_allowed")

    # Collab disabled globally
    ws_dis = _ws()
    identity = SimpleNamespace(subject=user.id, jti="jti", impersonator=None)
    with (
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(collab, "SessionService", return_value=Mock(require_active=AsyncMock())),
        patch.object(collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))),
        patch.object(
            collab,
            "SiteSettingsService",
            return_value=Mock(get_effective=AsyncMock(return_value=SimpleNamespace(collab_enabled=False))),
        ),
    ):
        await collab.collab_websocket(ws_dis, "ENG", "runbook")
    ws_dis.close.assert_awaited_once_with(code=4409, reason="collab_disabled")

    # Archived space / permission denied
    for active_space, can_edit, expected_reason in [
        (False, True, "space_not_active"),
        (True, False, "permission_denied"),
    ]:
        ws_perm = _ws()
        _, sp, pg, _, _, _ = _deps(active_space=active_space, can_edit=can_edit)
        sp_svc = Mock(get_by_key=AsyncMock(return_value=sp))
        sp_svc.permissions.can_edit_page = AsyncMock(return_value=can_edit)
        with (
            patch.object(collab, "get_session_factory", return_value=factory),
            patch.object(collab, "decode_token_identity", return_value=identity),
            patch.object(collab, "SessionService", return_value=Mock(require_active=AsyncMock())),
            patch.object(collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))),
            patch.object(
                collab,
                "SiteSettingsService",
                return_value=Mock(get_effective=AsyncMock(return_value=SimpleNamespace(collab_enabled=True))),
            ),
            patch.object(collab, "SpaceService", return_value=sp_svc),
            patch.object(collab, "PageService", return_value=Mock(get_by_slug=AsyncMock(return_value=pg))),
        ):
            await collab.collab_websocket(ws_perm, "ENG", "runbook")
        ws_perm.close.assert_awaited_once_with(code=4403, reason=expected_reason)


@pytest.mark.asyncio
async def test_collab_ws_session_happy_path_oversized_and_keepalive_revocation() -> None:
    user, space, page, factory, _, _ = _deps()
    identity = SimpleNamespace(subject=user.id, jti="jti", impersonator=None)

    seed_doc = pycrdt.Doc()
    seed_doc["title"] = pycrdt.Text("Runbook")

    ws = _ws(
        frames=[
            {"type": "websocket.receive", "text": "ignored"},
            {"type": "websocket.receive", "bytes": b"\xff"},  # malformed -> logged & continues
            {"type": "websocket.receive", "bytes": encode_sync_update(seed_doc.get_update())},
            {"type": "websocket.receive", "bytes": encode_control({"type": "seed_complete"})},
            {"type": "websocket.receive", "bytes": b"x" * (MAX_COLLAB_FRAME_BYTES + 1)},
        ]
    )

    hub = CollabHub()
    sp_svc = Mock(get_by_key=AsyncMock(return_value=space))
    sp_svc.permissions.can_edit_page = AsyncMock(return_value=True)
    with (
        patch.object(collab, "collab_hub", hub),
        patch.object(hub, "_load_state_row", AsyncMock(return_value=None)),
        patch.object(hub, "_persist_room_state", AsyncMock()),
        patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")),
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(collab, "SessionService", return_value=Mock(require_active=AsyncMock())),
        patch.object(collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))),
        patch.object(
            collab,
            "SiteSettingsService",
            return_value=Mock(get_effective=AsyncMock(return_value=SimpleNamespace(collab_enabled=True))),
        ),
        patch.object(collab, "SpaceService", return_value=sp_svc),
        patch.object(collab, "PageService", return_value=Mock(get_by_slug=AsyncMock(return_value=page))),
    ):
        await collab.collab_websocket(ws, "ENG", "runbook")

    ws.accept.assert_awaited_once()
    ws.close.assert_awaited_once_with(code=1009, reason="frame_too_large")
    assert hub.active_editors_count(page.id) == 0

    # Keepalive revocation: flip collab_enabled to False after handshake
    settings_mock = Mock(
        get_effective=AsyncMock(
            side_effect=[
                SimpleNamespace(collab_enabled=True),
                SimpleNamespace(collab_enabled=False),
            ]
        )
    )
    ws_rev = _ws(frames=[WebSocketDisconnect()])
    with (
        patch.object(collab, "_KEEPALIVE_INTERVAL_SECONDS", 0.01),
        patch.object(collab, "collab_hub", hub),
        patch.object(hub, "_load_state_row", AsyncMock(return_value=None)),
        patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")),
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(collab, "SessionService", return_value=Mock(require_active=AsyncMock())),
        patch.object(collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))),
        patch.object(collab, "SiteSettingsService", return_value=settings_mock),
        patch.object(collab, "SpaceService", return_value=sp_svc),
        patch.object(collab, "PageService", return_value=Mock(get_by_slug=AsyncMock(return_value=page))),
    ):
        async def wait_for_revocation(_msg=None):
            import asyncio

            await asyncio.sleep(0.05)
            raise WebSocketDisconnect()

        ws_rev.receive = AsyncMock(side_effect=wait_for_revocation)
        await collab.collab_websocket(ws_rev, "ENG", "runbook")

    ws_rev.close.assert_awaited_with(code=4409, reason="collab_disabled")
    hub.clear()


@pytest.mark.asyncio
async def test_collab_rest_endpoints_delegate_and_block_impersonation() -> None:
    user, space, page, _, _, _ = _deps()
    session = Mock()

    with pytest.raises(PermissionDeniedError, match="acting as another user"):
        await collab.discard_collab_draft(
            "ENG", "runbook", user=user, session=session, impersonator=user
        )

    sp_svc = Mock(get_by_key=AsyncMock(return_value=space))
    pg_svc = Mock(get_by_slug=AsyncMock(return_value=page))
    cb_svc = Mock(
        get_status=AsyncMock(return_value="status-read"),
        discard_shared_draft=AsyncMock(return_value="discard-result"),
    )
    with (
        patch.object(collab, "SpaceService", return_value=sp_svc),
        patch.object(collab, "PageService", return_value=pg_svc),
        patch.object(collab, "CollabService", return_value=cb_svc),
    ):
        assert await collab.collab_status("ENG", "runbook", user=user, session=session) == "status-read"
        assert (
            await collab.discard_collab_draft(
                "ENG", "runbook", user=user, session=session, impersonator=None
            )
            == "discard-result"
        )


@pytest.mark.asyncio
async def test_collab_ws_session_expired_and_rate_limited() -> None:
    user, space, page, factory, _, _ = _deps()
    identity = SimpleNamespace(subject=user.id, jti="jti", impersonator=None)

    ws_exp = _ws()
    with (
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(
            collab,
            "SessionService",
            return_value=Mock(require_active=AsyncMock(side_effect=RuntimeError("revoked"))),
        ),
    ):
        await collab.collab_websocket(ws_exp, "ENG", "runbook")
    ws_exp.close.assert_awaited_once_with(code=4401, reason="session_expired")

    ws_rate = _ws()
    hub = CollabHub()
    sp_svc = Mock(get_by_key=AsyncMock(return_value=space))
    sp_svc.permissions.can_edit_page = AsyncMock(return_value=True)
    with (
        patch.object(collab, "collab_hub", hub),
        patch.object(hub, "acquire_slot", side_effect=RuntimeError("limit")),
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(collab, "SessionService", return_value=Mock(require_active=AsyncMock())),
        patch.object(collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))),
        patch.object(
            collab,
            "SiteSettingsService",
            return_value=Mock(get_effective=AsyncMock(return_value=SimpleNamespace(collab_enabled=True))),
        ),
        patch.object(collab, "SpaceService", return_value=sp_svc),
        patch.object(collab, "PageService", return_value=Mock(get_by_slug=AsyncMock(return_value=page))),
    ):
        await collab.collab_websocket(ws_rate, "ENG", "runbook")
    ws_rate.close.assert_awaited_once_with(code=4429, reason="too_many_connections")

    # Lookup error during handshake -> 4403 permission_denied
    ws_not_found = _ws()
    with (
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(collab, "SessionService", return_value=Mock(require_active=AsyncMock())),
        patch.object(collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))),
        patch.object(
            collab,
            "SiteSettingsService",
            return_value=Mock(get_effective=AsyncMock(return_value=SimpleNamespace(collab_enabled=True))),
        ),
        patch.object(collab, "SpaceService", return_value=Mock(get_by_key=AsyncMock(side_effect=RuntimeError("missing")))),
    ):
        await collab.collab_websocket(ws_not_found, "ENG", "runbook")
    ws_not_found.close.assert_awaited_once_with(code=4403, reason="permission_denied")

    # websocket.disconnect message & unexpected receive error & keepalive clean stop + keepalive perm/err
    ws_disc = _ws(frames=[{"type": "websocket.disconnect"}])
    with (
        patch.object(collab, "_KEEPALIVE_INTERVAL_SECONDS", 0.01),
        patch.object(collab, "collab_hub", hub),
        patch.object(hub, "_load_state_row", AsyncMock(return_value=None)),
        patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")),
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(collab, "SessionService", return_value=Mock(require_active=AsyncMock())),
        patch.object(collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))),
        patch.object(
            collab,
            "SiteSettingsService",
            return_value=Mock(get_effective=AsyncMock(return_value=SimpleNamespace(collab_enabled=True))),
        ),
        patch.object(collab, "SpaceService", return_value=sp_svc),
        patch.object(collab, "PageService", return_value=Mock(get_by_slug=AsyncMock(return_value=page))),
    ):
        await collab.collab_websocket(ws_disc, "ENG", "runbook")

    # Keepalive loop clean exit via stop_event + permission revoked + exception in keepalive
    import asyncio

    sp_perm_rev = Mock(get_by_key=AsyncMock(return_value=space))
    sp_perm_rev.permissions.can_edit_page = AsyncMock(side_effect=[True, False])
    ws_perm_rev = _ws()

    async def slow_disconnect():
        await asyncio.sleep(0.05)
        return {"type": "websocket.disconnect"}

    ws_perm_rev.receive = AsyncMock(side_effect=slow_disconnect)
    with (
        patch.object(collab, "_KEEPALIVE_INTERVAL_SECONDS", 0.01),
        patch.object(collab, "collab_hub", hub),
        patch.object(hub, "_load_state_row", AsyncMock(return_value=None)),
        patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")),
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(collab, "SessionService", return_value=Mock(require_active=AsyncMock())),
        patch.object(collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))),
        patch.object(
            collab,
            "SiteSettingsService",
            return_value=Mock(get_effective=AsyncMock(return_value=SimpleNamespace(collab_enabled=True))),
        ),
        patch.object(collab, "SpaceService", return_value=sp_perm_rev),
        patch.object(collab, "PageService", return_value=Mock(get_by_slug=AsyncMock(return_value=page))),
    ):
        await collab.collab_websocket(ws_perm_rev, "ENG", "runbook")
    ws_perm_rev.close.assert_awaited_with(code=4403, reason="permission_revoked")

    ws_ka_err = _ws()
    sp_svc.permissions.can_edit_page = AsyncMock(return_value=True)
    ws_ka_err.receive = AsyncMock(side_effect=slow_disconnect)
    sess_mock = Mock(require_active=AsyncMock(side_effect=[None, RuntimeError("boom")]))
    with (
        patch.object(collab, "_KEEPALIVE_INTERVAL_SECONDS", 0.01),
        patch.object(collab, "collab_hub", hub),
        patch.object(hub, "_load_state_row", AsyncMock(return_value=None)),
        patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")),
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(collab, "SessionService", return_value=sess_mock),
        patch.object(collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))),
        patch.object(
            collab,
            "SiteSettingsService",
            return_value=Mock(get_effective=AsyncMock(return_value=SimpleNamespace(collab_enabled=True))),
        ),
        patch.object(collab, "SpaceService", return_value=sp_svc),
        patch.object(collab, "PageService", return_value=Mock(get_by_slug=AsyncMock(return_value=page))),
    ):
        await collab.collab_websocket(ws_ka_err, "ENG", "runbook")
    ws_ka_err.close.assert_awaited_with(code=4401, reason="session_expired")

    # Generic exception from receive() is swallowed cleanly
    ws_drop = _ws(frames=[RuntimeError("network reset")])
    with (
        patch.object(collab, "collab_hub", hub),
        patch.object(hub, "_load_state_row", AsyncMock(return_value=None)),
        patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")),
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(collab, "SessionService", return_value=Mock(require_active=AsyncMock())),
        patch.object(collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))),
        patch.object(
            collab,
            "SiteSettingsService",
            return_value=Mock(get_effective=AsyncMock(return_value=SimpleNamespace(collab_enabled=True))),
        ),
        patch.object(collab, "SpaceService", return_value=sp_svc),
        patch.object(collab, "PageService", return_value=Mock(get_by_slug=AsyncMock(return_value=page))),
    ):
        await collab.collab_websocket(ws_drop, "ENG", "runbook")

    hub.clear()


async def test_collab_ws_stays_open_until_a_later_check_finds_the_access_gone() -> None:
    import asyncio

    user, space, page, factory, _, _ = _deps()
    identity = SimpleNamespace(subject=user.id, jti="jti", impersonator=None)
    closed = asyncio.Event()
    spaces = Mock(get_by_key=AsyncMock(return_value=space))
    # The handshake and the first keepalive check pass; the second one does not.
    spaces.permissions.can_edit_page = AsyncMock(side_effect=[True, True, False])
    ws = _ws()

    async def until_closed() -> dict[str, object]:
        await asyncio.wait_for(closed.wait(), timeout=10)
        return {"type": "websocket.disconnect"}

    async def close(**_kwargs: object) -> None:
        closed.set()

    ws.receive = AsyncMock(side_effect=until_closed)
    ws.close = AsyncMock(side_effect=close)
    hub = CollabHub()
    with (
        patch.object(collab, "_KEEPALIVE_INTERVAL_SECONDS", 0),
        patch.object(collab, "collab_hub", hub),
        patch.object(hub, "_load_state_row", AsyncMock(return_value=None)),
        patch("app.modules.collab.room.get_redis", side_effect=OSError("no redis")),
        patch.object(collab, "get_session_factory", return_value=factory),
        patch.object(collab, "decode_token_identity", return_value=identity),
        patch.object(collab, "SessionService", return_value=Mock(require_active=AsyncMock())),
        patch.object(
            collab, "AuthService", return_value=Mock(get_active_user=AsyncMock(return_value=user))
        ),
        patch.object(
            collab,
            "SiteSettingsService",
            return_value=Mock(
                get_effective=AsyncMock(return_value=SimpleNamespace(collab_enabled=True))
            ),
        ),
        patch.object(collab, "SpaceService", return_value=spaces),
        patch.object(
            collab, "PageService", return_value=Mock(get_by_slug=AsyncMock(return_value=page))
        ),
    ):
        await collab.collab_websocket(ws, "ENG", "runbook")

    ws.close.assert_awaited_once_with(code=4403, reason="permission_revoked")
    assert spaces.permissions.can_edit_page.await_count == 3
    hub.clear()
