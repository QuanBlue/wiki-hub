"""An open presence socket is checked again and again: it closes once its viewer may no longer
be there, and survives a database that is briefly away."""

from __future__ import annotations

import asyncio
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from starlette.websockets import WebSocketDisconnect

from app.api.v1 import pages
from app.core.exceptions import AuthenticationError, NotFoundError


class Socket:
    """A browser that stays until the server closes the connection."""

    def __init__(self) -> None:
        self.cookies = {"wikihub_access": "token"}
        self.query_params: dict[str, str] = {}
        self.closed = asyncio.Event()
        self.close = AsyncMock(side_effect=lambda **_: self.closed.set())
        self.accept = AsyncMock()
        self.send_json = AsyncMock()
        self.send_text = AsyncMock()

    async def receive_text(self) -> str:
        await asyncio.wait_for(self.closed.wait(), timeout=10)
        raise WebSocketDisconnect()


@pytest.fixture
def services(monkeypatch: pytest.MonkeyPatch) -> Iterator[SimpleNamespace]:
    user = SimpleNamespace(id=uuid.uuid4(), username="alice")
    page = SimpleNamespace(id=uuid.uuid4(), updated_at=datetime.now(UTC))
    fakes = SimpleNamespace(
        user=user,
        page=page,
        require_active=AsyncMock(),
        get_page=AsyncMock(return_value=page),
        can_view=AsyncMock(return_value=True),
        leave=AsyncMock(),
        pubsub=Mock(
            subscribe=AsyncMock(),
            get_message=AsyncMock(return_value=None),
            unsubscribe=AsyncMock(),
            aclose=AsyncMock(),
        ),
    )

    @asynccontextmanager
    async def session() -> AsyncIterator[Mock]:
        yield Mock()

    spaces = Mock(get_by_key=AsyncMock(return_value=SimpleNamespace(key="ENG")))
    spaces.permissions.can_view_page = fakes.can_view
    identity = SimpleNamespace(subject=user.id, jti="jti")
    monkeypatch.setattr(pages, "_PRESENCE_REVALIDATE_SECONDS", 0)
    monkeypatch.setattr(pages, "get_session_factory", lambda: session)
    monkeypatch.setattr(pages, "decode_token_identity", lambda _token: identity)
    monkeypatch.setattr(
        pages, "SessionService", lambda _db: Mock(require_active=fakes.require_active)
    )
    monkeypatch.setattr(
        pages, "AuthService", lambda _db: Mock(get_active_user=AsyncMock(return_value=user))
    )
    monkeypatch.setattr(pages, "SpaceService", lambda _db: spaces)
    monkeypatch.setattr(pages, "PageService", lambda _db: Mock(get_by_slug=fakes.get_page))
    monkeypatch.setattr(pages, "get_redis", lambda: Mock(pubsub=Mock(return_value=fakes.pubsub)))
    monkeypatch.setattr(pages.PresenceService, "heartbeat", AsyncMock(return_value=[]))
    monkeypatch.setattr(pages.PresenceService, "leave", fakes.leave)
    yield fakes


async def test_the_socket_closes_when_the_session_ends(services: SimpleNamespace) -> None:
    # Opening, one good check, a database blip (not a sign-out), then signed out.
    services.require_active.side_effect = [
        None,
        None,
        RuntimeError("the database is away"),
        AuthenticationError("signed out"),
    ]
    socket = Socket()

    await pages.page_presence_websocket(socket, "ENG", "runbook")  # type: ignore[arg-type]

    socket.accept.assert_awaited_once()
    socket.close.assert_awaited_once_with(code=1008)
    assert services.require_active.await_count == 4
    services.leave.assert_awaited_once_with(services.page.id, services.user.id)


async def test_the_socket_closes_when_the_page_may_no_longer_be_read(
    services: SimpleNamespace,
) -> None:
    services.can_view.side_effect = [True, True, False]
    socket = Socket()

    await pages.page_presence_websocket(socket, "ENG", "runbook")  # type: ignore[arg-type]

    socket.close.assert_awaited_once_with(code=1008)
    assert services.can_view.await_count == 3


async def test_the_socket_closes_when_the_page_is_gone(services: SimpleNamespace) -> None:
    services.get_page.side_effect = [services.page, NotFoundError("Page not found.")]
    socket = Socket()

    await pages.page_presence_websocket(socket, "ENG", "runbook")  # type: ignore[arg-type]

    socket.close.assert_awaited_once_with(code=1008)


async def test_quiet_moments_and_text_events_are_both_handled(
    services: SimpleNamespace, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(pages, "_PRESENCE_REVALIDATE_SECONDS", 3600)
    socket = Socket()
    socket.send_text.side_effect = lambda _text: socket.closed.set()
    services.pubsub.get_message.side_effect = [
        None,
        {"type": "subscribe", "data": 1},
        {"type": "message", "data": '{"type":"page_saved"}'},
    ]

    await pages.page_presence_websocket(socket, "ENG", "runbook")  # type: ignore[arg-type]

    socket.send_text.assert_awaited_once_with('{"type":"page_saved"}')
