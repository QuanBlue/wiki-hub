"""Unit tests for automatic direct chat messaging during internal page shares."""

from __future__ import annotations

import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import pytest

from app.core.exceptions import PermissionDeniedError
from app.modules.shares.service import ShareService
from app.schemas.share import ShareCreate


@pytest.fixture
def mock_session() -> AsyncMock:
    session = AsyncMock()
    session.add = Mock()
    session.flush = AsyncMock()
    session.scalar = AsyncMock(return_value=1)
    return session


def _setup_share_service(
    mock_session: AsyncMock,
    *,
    recipients: list[SimpleNamespace],
    can_view_usernames: set[str],
    impersonator: SimpleNamespace | None = None,
) -> tuple[ShareService, SimpleNamespace]:
    sharer = SimpleNamespace(id=uuid.uuid4(), username="alice")
    space = SimpleNamespace(id=uuid.uuid4(), key="ENG")
    page = SimpleNamespace(id=uuid.uuid4(), slug="runbook", title="Runbook")

    service = ShareService(mock_session, sharer, impersonator=impersonator)
    service._resolve = AsyncMock(return_value=(space, page))
    service._count = AsyncMock(return_value=len(can_view_usernames))

    async def can_view(_page: object, person: SimpleNamespace) -> bool:
        return person.username in can_view_usernames

    service.spaces = SimpleNamespace(permissions=SimpleNamespace(can_view_page=can_view))
    mock_session.scalars.return_value = recipients
    return service, page


async def test_share_sends_direct_message_to_authorized_recipients_only(
    mock_session: AsyncMock,
) -> None:
    bob = SimpleNamespace(id=uuid.uuid4(), username="bob")
    outsider = SimpleNamespace(id=uuid.uuid4(), username="carol")
    service, page = _setup_share_service(
        mock_session,
        recipients=[bob, outsider],
        can_view_usernames={"bob"},
    )

    conv = SimpleNamespace(id=uuid.uuid4())
    msg_instance = SimpleNamespace(
        is_enabled=AsyncMock(return_value=True),
        get_or_create_direct=AsyncMock(return_value=conv),
        send_message=AsyncMock(),
    )

    with (
        patch("app.modules.shares.service.notify", new=AsyncMock()) as mock_notify,
        patch("app.modules.shares.service.MessageService", return_value=msg_instance),
    ):
        result = await service.share(
            "ENG",
            "runbook",
            ShareCreate(recipients=["bob", "carol", "missing"], message="  Please review  "),
        )

    assert result.shared == ["bob"]
    assert result.no_access == ["carol"]
    assert result.not_found == ["missing"]
    assert result.messaged == ["bob"]
    mock_notify.assert_awaited_once()
    msg_instance.get_or_create_direct.assert_awaited_once_with(service.user, bob.id)
    msg_instance.send_message.assert_awaited_once_with(
        service.user,
        conv.id,
        body="Please review",
        shared_page_id=page.id,
    )


async def test_share_skips_direct_message_when_chat_disabled(mock_session: AsyncMock) -> None:
    bob = SimpleNamespace(id=uuid.uuid4(), username="bob")
    service, _page = _setup_share_service(
        mock_session,
        recipients=[bob],
        can_view_usernames={"bob"},
    )
    msg_instance = SimpleNamespace(
        is_enabled=AsyncMock(return_value=False),
        get_or_create_direct=AsyncMock(),
        send_message=AsyncMock(),
    )

    with (
        patch("app.modules.shares.service.notify", new=AsyncMock()) as mock_notify,
        patch("app.modules.shares.service.MessageService", return_value=msg_instance),
    ):
        result = await service.share(
            "ENG",
            "runbook",
            ShareCreate(recipients=["bob"], message="Hello"),
        )

    assert result.shared == ["bob"]
    assert result.messaged == []
    mock_notify.assert_awaited_once()
    msg_instance.get_or_create_direct.assert_not_called()
    msg_instance.send_message.assert_not_called()


async def test_share_skips_direct_message_when_impersonating(mock_session: AsyncMock) -> None:
    bob = SimpleNamespace(id=uuid.uuid4(), username="bob")
    impersonator = SimpleNamespace(id=uuid.uuid4(), username="admin")
    service, _page = _setup_share_service(
        mock_session,
        recipients=[bob],
        can_view_usernames={"bob"},
        impersonator=impersonator,
    )

    with (
        patch("app.modules.shares.service.notify", new=AsyncMock()) as mock_notify,
        patch("app.modules.shares.service.MessageService") as mock_msg_cls,
    ):
        result = await service.share(
            "ENG",
            "runbook",
            ShareCreate(recipients=["bob"]),
        )

    assert result.shared == ["bob"]
    assert result.messaged == []
    mock_notify.assert_awaited_once()
    mock_msg_cls.assert_not_called()


async def test_share_stops_messaging_cleanly_on_permission_denied(
    mock_session: AsyncMock,
) -> None:
    bob = SimpleNamespace(id=uuid.uuid4(), username="bob")
    service, _page = _setup_share_service(
        mock_session,
        recipients=[bob],
        can_view_usernames={"bob"},
    )
    msg_instance = SimpleNamespace(
        is_enabled=AsyncMock(return_value=True),
        get_or_create_direct=AsyncMock(
            side_effect=PermissionDeniedError("Messaging is disabled", code="chat_disabled")
        ),
        send_message=AsyncMock(),
    )

    with (
        patch("app.modules.shares.service.notify", new=AsyncMock()) as mock_notify,
        patch("app.modules.shares.service.MessageService", return_value=msg_instance),
    ):
        result = await service.share(
            "ENG",
            "runbook",
            ShareCreate(recipients=["bob"]),
        )

    assert result.shared == ["bob"]
    assert result.messaged == []
    mock_notify.assert_awaited_once()
