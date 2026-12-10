"""Unit tests covering edge cases & error branches of MessageService and messages router."""

from __future__ import annotations

import asyncio
import contextlib
import json
import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from httpx import AsyncClient
from pydantic import ValidationError as PydanticValidationError
from sqlalchemy.exc import IntegrityError

from app.api.deps import get_current_user, get_db, get_impersonator
from app.api.v1 import messages as messages_api
from app.core.exceptions import (
    BadRequestError,
    NotFoundError,
    PayloadTooLargeError,
    PermissionDeniedError,
    ServiceUnavailableError,
    UnsupportedMediaTypeError,
    ValidationError,
)
from app.models.message import ChatConversation, ChatMessage, ChatParticipant
from app.modules.messages import service as msg_service_mod
from app.modules.messages.service import MessageService, UploadedChatFile, _excerpt_of, _utc
from app.schemas.message import (
    ALLOWED_REACTION_EMOJIS,
    MAX_ATTACHMENTS_PER_MESSAGE,
    MAX_GROUP_MEMBERS,
    MAX_MESSAGE_LENGTH,
    GroupConversationCreate,
    GroupConversationUpdate,
    MessageUpdate,
    ReactionToggle,
)


def _user(uid: uuid.UUID | None = None, name: str = "Alice") -> SimpleNamespace:
    return SimpleNamespace(
        id=uid or uuid.uuid4(),
        username=name.lower(),
        full_name=name,
        email=f"{name.lower()}@example.com",
        avatar_url=None,
        avatar_object_key=None,
        avatar_content_type=None,
        avatar_crop=None,
        avatar_updated_at=None,
        status_emoji="",
        status_text="",
        status_expires_at=None,
        welcome_effect="",
        is_active=True,
        is_superuser=False,
    )


def test_schema_validators_and_helpers() -> None:
    with pytest.raises(PydanticValidationError):
        GroupConversationCreate(title="   ", member_ids=[uuid.uuid4()])
    with pytest.raises(PydanticValidationError):
        GroupConversationUpdate(title="   ")
    with pytest.raises(PydanticValidationError):
        MessageUpdate(body="   ")
    with pytest.raises(PydanticValidationError):
        ReactionToggle(emoji="🚀")

    assert GroupConversationCreate(title="  Team  ", member_ids=[uuid.uuid4()]).title == "Team"
    assert GroupConversationUpdate(title="  Team 2  ").title == "Team 2"
    assert MessageUpdate(body="  Hello  ").body == "Hello"
    assert ReactionToggle(emoji=ALLOWED_REACTION_EMOJIS[0]).emoji == ALLOWED_REACTION_EMOJIS[0]
    assert _utc(None) is None
    naive = datetime(2026, 1, 1, 12, 0)
    assert _utc(naive).tzinfo == UTC
    assert _excerpt_of("<p>Hello &amp; <b>world</b></p>", max_len=100) == "Hello & world"
    assert _excerpt_of("a " * 200, max_len=10).endswith("…")

    assert messages_api._parse_optional_uuid(None, "f") is None
    assert messages_api._parse_optional_uuid("   ", "f") is None
    uid = uuid.uuid4()
    assert messages_api._parse_optional_uuid(str(uid), "f") == uid
    with pytest.raises(ValidationError):
        messages_api._parse_optional_uuid("bad-uuid", "f")


def test_user_read_builds_avatar_and_clears_expired_status() -> None:
    u = _user()
    u.avatar_url = "https://cdn.example.com/a.png"
    assert msg_service_mod._avatar_url_of(u) == "https://cdn.example.com/a.png"
    u.avatar_url = None
    u.avatar_object_key = "avatars/1.png"
    u.status_emoji = "🎉"
    u.status_text = "Party"
    u.status_expires_at = datetime.now(UTC) - timedelta(minutes=1)
    u.welcome_effect = "sakura"
    read = msg_service_mod._build_user_read(u, {})
    assert read.avatar_url is not None and read.avatar_url.endswith("/avatar")
    assert read.status_emoji == ""
    assert read.status_text == ""
    assert read.status_expires_at is None
    assert read.welcome_effect == "sakura"


@pytest.mark.asyncio
async def test_service_validation_and_error_branches(monkeypatch: pytest.MonkeyPatch) -> None:
    session = AsyncMock()
    session.add = Mock()
    session.add_all = Mock()
    svc = MessageService(session)
    actor = _user(name="Actor")
    conv_id = uuid.uuid4()

    # Disabled guard
    monkeypatch.setattr(svc, "is_enabled", AsyncMock(return_value=False))
    with pytest.raises(PermissionDeniedError):
        await svc.require_enabled()

    monkeypatch.setattr(svc, "is_enabled", AsyncMock(return_value=True))

    # Empty conversation list shortcut
    empty_res = Mock()
    empty_res.all.return_value = []
    session.scalars = AsyncMock(return_value=empty_res)
    assert await svc.list_conversations(actor) == []

    # Direct conversation concurrency IntegrityError fallback
    target = _user(name="Bob")
    session.get = AsyncMock(return_value=target)
    existing_conv = ChatConversation(
        id=conv_id, kind="direct", direct_key="k", created_by_id=actor.id
    )
    existing_conv.created_at = datetime.now(UTC)
    none_res = Mock()
    none_res.scalar_one_or_none.return_value = None
    found_res = Mock()
    found_res.scalar_one.return_value = existing_conv
    session.execute = AsyncMock(side_effect=[none_res, found_res])

    nested_cm = AsyncMock()
    nested_cm.__aenter__ = AsyncMock(side_effect=IntegrityError("dup", {}, Exception()))
    nested_cm.__aexit__ = AsyncMock(return_value=False)
    session.begin_nested = Mock(return_value=nested_cm)
    monkeypatch.setattr(svc, "_hydrate_conversations", AsyncMock(return_value=["hydrated"]))
    assert await svc.get_or_create_direct(actor, target.id) == "hydrated"

    # Group validation edges
    with pytest.raises(BadRequestError):
        await svc.create_group(actor, title="   ", member_ids=[uuid.uuid4()])
    with pytest.raises(BadRequestError):
        await svc.create_group(actor, title="Team", member_ids=[actor.id])
    with pytest.raises(BadRequestError):
        await svc.create_group(
            actor, title="Team", member_ids=[uuid.uuid4() for _ in range(MAX_GROUP_MEMBERS + 1)]
        )
    missing_users_res = Mock()
    missing_users_res.all.return_value = []
    session.scalars = AsyncMock(return_value=missing_users_res)
    with pytest.raises(BadRequestError):
        await svc.create_group(actor, title="Team", member_ids=[uuid.uuid4()])

    # _get_active_participant missing conv & non-member
    session.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await svc.get_conversation(actor, conv_id)

    conv_obj = ChatConversation(id=conv_id, kind="group", title="G", created_by_id=actor.id)
    session.get = AsyncMock(return_value=conv_obj)
    no_part = Mock()
    no_part.scalar_one_or_none.return_value = None
    session.execute = AsyncMock(return_value=no_part)
    with pytest.raises(PermissionDeniedError):
        await svc.get_conversation(actor, conv_id)

    # Group rename / avatar errors
    admin_part = ChatParticipant(conversation_id=conv_id, user_id=actor.id, role="owner")
    monkeypatch.setattr(
        svc, "_get_active_participant", AsyncMock(return_value=(conv_obj, admin_part))
    )
    with pytest.raises(BadRequestError):
        await svc.update_group(actor, conv_id, title="  ")
    with pytest.raises(UnsupportedMediaTypeError):
        await svc.upload_group_avatar(
            actor, conv_id, content_type="image/svg+xml", data=b"x", storage=AsyncMock()
        )
    with pytest.raises(BadRequestError):
        await svc.upload_group_avatar(
            actor, conv_id, content_type="image/png", data=b"", storage=AsyncMock()
        )
    with pytest.raises(PayloadTooLargeError):
        await svc.upload_group_avatar(
            actor,
            conv_id,
            content_type="image/png",
            data=b"x" * (6 * 1024 * 1024),
            storage=AsyncMock(),
        )

    dm_conv = ChatConversation(id=conv_id, kind="direct", created_by_id=actor.id)
    monkeypatch.setattr(
        svc, "_get_active_participant", AsyncMock(return_value=(dm_conv, admin_part))
    )
    with pytest.raises(BadRequestError):
        await svc.upload_group_avatar(
            actor, conv_id, content_type="image/png", data=b"123", storage=AsyncMock()
        )
    with pytest.raises(BadRequestError):
        await svc.add_members(actor, conv_id, user_ids=[uuid.uuid4()])
    with pytest.raises(BadRequestError):
        await svc.remove_or_leave_member(actor, conv_id, actor.id)

    # Group add/remove permissions & validation
    monkeypatch.setattr(
        svc, "_get_active_participant", AsyncMock(return_value=(conv_obj, admin_part))
    )
    with pytest.raises(BadRequestError):
        await svc.add_members(actor, conv_id, user_ids=[actor.id])
    missing_res = Mock()
    missing_res.all.return_value = []
    session.scalars = AsyncMock(return_value=missing_res)
    with pytest.raises(BadRequestError):
        await svc.add_members(actor, conv_id, user_ids=[target.id])

    # Already-member error & max group members check
    existing_target_res = Mock()
    existing_target_res.all.return_value = [target]
    already_part_res = Mock()
    already_part_res.all.return_value = [
        ChatParticipant(conversation_id=conv_id, user_id=target.id, role="member", left_at=None)
    ]
    session.scalars = AsyncMock(side_effect=[existing_target_res, already_part_res])
    with pytest.raises(BadRequestError):
        await svc.add_members(actor, conv_id, user_ids=[target.id])

    # Max group members exceeded after re-joining a former member
    rejoin_part_res = Mock()
    rejoin_part_res.all.return_value = [
        ChatParticipant(
            conversation_id=conv_id,
            user_id=target.id,
            role="member",
            left_at=datetime.now(UTC),
        )
    ]
    session.scalars = AsyncMock(side_effect=[existing_target_res, rejoin_part_res])
    session.scalar = AsyncMock(return_value=MAX_GROUP_MEMBERS + 2)
    with pytest.raises(BadRequestError):
        await svc.add_members(actor, conv_id, user_ids=[target.id])

    member_part = ChatParticipant(conversation_id=conv_id, user_id=actor.id, role="member")
    monkeypatch.setattr(
        svc, "_get_active_participant", AsyncMock(return_value=(conv_obj, member_part))
    )
    with pytest.raises(PermissionDeniedError):
        await svc.add_members(actor, conv_id, user_ids=[uuid.uuid4()])

    # Admin cannot remove owner
    sub_admin = ChatParticipant(conversation_id=conv_id, user_id=actor.id, role="admin")
    owner_target = ChatParticipant(conversation_id=conv_id, user_id=target.id, role="owner")
    monkeypatch.setattr(
        svc, "_get_active_participant", AsyncMock(return_value=(conv_obj, sub_admin))
    )
    target_res = Mock()
    target_res.scalar_one_or_none.return_value = owner_target
    session.execute = AsyncMock(return_value=target_res)
    with pytest.raises(PermissionDeniedError):
        await svc.remove_or_leave_member(actor, conv_id, target.id)

    # Send message validation + storage failure cleanup
    monkeypatch.setattr(
        svc, "_get_active_participant", AsyncMock(return_value=(conv_obj, admin_part))
    )
    with pytest.raises(BadRequestError):
        await svc.send_message(actor, conv_id, body="x" * (MAX_MESSAGE_LENGTH + 1))
    with pytest.raises(BadRequestError):
        await svc.send_message(
            actor,
            conv_id,
            files=[
                UploadedChatFile("a.txt", "text/plain", b"1")
                for _ in range(MAX_ATTACHMENTS_PER_MESSAGE + 1)
            ],
        )
    with pytest.raises(BadRequestError):
        await svc.send_message(actor, conv_id, body="   ")

    monkeypatch.setattr(
        "app.modules.messages.service.SiteSettingsService.get_effective",
        AsyncMock(
            return_value=SimpleNamespace(
                chat_enabled=True,
                allowed_attachment_types=["png"],
                max_upload_size_bytes=10,
                max_upload_size_mb=1,
            )
        ),
    )
    with pytest.raises(UnsupportedMediaTypeError):
        await svc.send_message(
            actor, conv_id, files=[UploadedChatFile("doc.exe", "application/octet-stream", b"x")]
        )
    with pytest.raises(BadRequestError):
        await svc.send_message(actor, conv_id, files=[UploadedChatFile("a.png", "image/png", b"")])
    with pytest.raises(PayloadTooLargeError):
        await svc.send_message(
            actor, conv_id, files=[UploadedChatFile("a.png", "image/png", b"x" * 20)]
        )

    # Storage failure on 2nd blob deletes 1st blob
    failing_storage = AsyncMock()
    failing_storage.put = AsyncMock(side_effect=[None, ServiceUnavailableError("boom")])
    failing_storage.delete = AsyncMock()
    with pytest.raises(ServiceUnavailableError):
        await svc.send_message(
            actor,
            conv_id,
            files=[
                UploadedChatFile("a.png", "image/png", b"123"),
                UploadedChatFile("b.png", "image/png", b"456"),
            ],
            storage=failing_storage,
        )
    failing_storage.delete.assert_awaited_once()

    # Edit / unsend / react errors
    session.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await svc.edit_message(actor, uuid.uuid4(), body="hi")
    with pytest.raises(NotFoundError):
        await svc.unsend_message(actor, uuid.uuid4(), storage=AsyncMock())
    with pytest.raises(NotFoundError):
        await svc.toggle_reaction(actor, uuid.uuid4(), emoji="👍")
    with pytest.raises(NotFoundError):
        await svc.read_attachment(actor, uuid.uuid4(), storage=AsyncMock())

    sys_msg = ChatMessage(
        id=uuid.uuid4(), conversation_id=conv_id, sender_id=actor.id, kind="system", body=""
    )
    session.get = AsyncMock(return_value=sys_msg)
    with pytest.raises(BadRequestError):
        await svc.edit_message(actor, sys_msg.id, body="edit")
    with pytest.raises(BadRequestError):
        await svc.unsend_message(actor, sys_msg.id, storage=AsyncMock())
    with pytest.raises(BadRequestError):
        await svc.toggle_reaction(actor, sys_msg.id, emoji="👍")

    # Search empty query + user with no active conversations + missing message in conv + empty hydrations
    assert await svc.search_messages(actor, q="   ") == []
    no_conv_res = Mock()
    no_conv_res.all.return_value = []
    session.scalars = AsyncMock(return_value=no_conv_res)
    assert await svc.search_messages(actor, q="hello") == []

    session.get = AsyncMock(return_value=None)
    with pytest.raises(NotFoundError):
        await svc._get_message_in_conv(conv_id, uuid.uuid4())
    assert await svc._hydrate_messages([], viewer=actor) == []
    assert await MessageService(session)._hydrate_conversations([], viewer=actor) == []

    # Edit empty / too long body in service directly + mark_read on empty conv + mark_read same msg + typing solo
    text_msg = ChatMessage(
        id=uuid.uuid4(),
        conversation_id=conv_id,
        sender_id=actor.id,
        kind="text",
        body="old",
        created_at=datetime.now(UTC),
    )
    monkeypatch.setattr(
        svc, "_get_active_participant", AsyncMock(return_value=(conv_obj, admin_part))
    )
    session.get = AsyncMock(return_value=text_msg)
    with pytest.raises(BadRequestError):
        await svc.edit_message(actor, text_msg.id, body="   ")
    with pytest.raises(BadRequestError):
        await svc.edit_message(actor, text_msg.id, body="x" * (MAX_MESSAGE_LENGTH + 1))

    empty_conv = ChatConversation(
        id=conv_id, kind="group", title="E", created_by_id=actor.id, last_message_id=None
    )
    monkeypatch.setattr(
        svc, "_get_active_participant", AsyncMock(return_value=(empty_conv, admin_part))
    )
    await svc.mark_read(actor, conv_id)

    same_part = ChatParticipant(
        conversation_id=conv_id,
        user_id=actor.id,
        role="owner",
        last_read_message_id=text_msg.id,
        last_read_at=text_msg.created_at,
    )
    monkeypatch.setattr(
        svc, "_get_active_participant", AsyncMock(return_value=(empty_conv, same_part))
    )
    await svc.mark_read(actor, conv_id, message_id=text_msg.id)

    monkeypatch.setattr(svc, "_active_member_ids", AsyncMock(return_value=[actor.id]))
    await svc.send_typing(actor, conv_id, is_typing=True)


@pytest.mark.asyncio
async def test_api_stream_keepalive_and_send_errors(
    app,
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    with pytest.raises(PermissionDeniedError):
        messages_api.require_not_impersonating(_user())  # type: ignore[arg-type]

    fake_user = _user(name="Tester")
    fake_session = AsyncMock()
    app.dependency_overrides[get_current_user] = lambda: fake_user
    app.dependency_overrides[get_db] = lambda: fake_session
    app.dependency_overrides[get_impersonator] = lambda: None
    monkeypatch.setattr(messages_api.rate_limit, "enforce", AsyncMock())
    monkeypatch.setattr(MessageService, "require_enabled", AsyncMock())
    monkeypatch.setattr(
        "app.api.v1.messages.SiteSettingsService.get_effective",
        AsyncMock(return_value=SimpleNamespace(max_upload_size_bytes=5, max_upload_size_mb=1)),
    )
    try:
        conv_id = uuid.uuid4()
        # Invalid JSON body -> 400
        res = await client.post(
            f"/api/v1/messages/conversations/{conv_id}/messages",
            content=b"{not-json",
            headers={"Content-Type": "application/json"},
        )
        assert res.status_code == 400

        # Invalid schema JSON -> 422
        res = await client.post(
            f"/api/v1/messages/conversations/{conv_id}/messages",
            json={"body": "x" * (MAX_MESSAGE_LENGTH + 5)},
        )
        assert res.status_code == 422

        # Too many multipart files -> 400
        res = await client.post(
            f"/api/v1/messages/conversations/{conv_id}/messages",
            files=[
                ("files", (f"f{i}.txt", b"1", "text/plain"))
                for i in range(MAX_ATTACHMENTS_PER_MESSAGE + 1)
            ],
        )
        assert res.status_code == 400

        # Multipart file exceeds max_upload_size_bytes -> 413
        res = await client.post(
            f"/api/v1/messages/conversations/{conv_id}/messages",
            files=[("files", ("big.txt", b"1234567", "text/plain"))],
        )
        assert res.status_code == 413

        # Closing SSE stream mid-flight cancels pending_next cleanly (covers lines 178-180)
        async def slow_sub(_user_id: uuid.UUID):
            await asyncio.sleep(5.0)
            yield json.dumps({"type": "noop"})

        fake_stream_session = AsyncMock()
        fake_stream_session.__aenter__ = AsyncMock(return_value=fake_stream_session)
        fake_stream_session.__aexit__ = AsyncMock(return_value=False)
        monkeypatch.setattr(
            messages_api, "get_session_factory", lambda: lambda: fake_stream_session
        )
        monkeypatch.setattr(
            messages_api,
            "decode_token_identity",
            lambda _t: SimpleNamespace(subject=fake_user.id, jti="jti", impersonator=None),
        )
        monkeypatch.setattr(messages_api.SessionService, "require_active", AsyncMock())
        monkeypatch.setattr(
            messages_api.AuthService, "get_active_user", AsyncMock(return_value=fake_user)
        )
        monkeypatch.setattr(MessageService, "list_partner_ids", AsyncMock(return_value=[]))
        monkeypatch.setattr(messages_api.broker, "subscribe_user", slow_sub)
        monkeypatch.setattr(messages_api.presence, "mark_online", AsyncMock(return_value=False))
        monkeypatch.setattr(messages_api.presence, "mark_offline", AsyncMock(return_value=False))

        fake_req = SimpleNamespace(
            headers={"Authorization": "Bearer tok"},
            cookies={},
        )
        streaming_resp = await messages_api.stream_events(fake_req)  # type: ignore[arg-type]
        gen = streaming_resp.body_iterator
        first_chunk = await anext(gen)
        assert "connected" in first_chunk
        # Pull one iteration while slow_sub is pending -> hits wait, then close iterator cleanly
        task = asyncio.create_task(anext(gen))
        await asyncio.sleep(0.02)
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        await gen.aclose()  # type: ignore[attr-defined]
    finally:
        app.dependency_overrides.clear()
