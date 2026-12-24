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
from app.models.message import (
    ChatAttachment,
    ChatConversation,
    ChatMessage,
    ChatParticipant,
    ChatPinnedMessage,
    ChatPoll,
    ChatPollOption,
    ChatPollVote,
)
from app.modules.messages import service as msg_service_mod
from app.modules.messages.service import (
    ALL_MENTION_TOKENS,
    MessageService,
    UploadedChatFile,
    _detect_image_mime,
    _excerpt_of,
    _normalize_mime,
    _resolve_mentioned_members,
    _utc,
)
from app.schemas.message import (
    ALLOWED_CHAT_THEMES,
    ALLOWED_REACTION_EMOJIS,
    MAX_ATTACHMENTS_PER_MESSAGE,
    MAX_CHAT_ATTACHMENT_BYTES,
    MAX_FORWARD_TARGETS,
    MAX_GROUP_MEMBERS,
    MAX_MESSAGE_LENGTH,
    MAX_PINS_PER_CONVERSATION,
    MAX_POLL_OPTION_LENGTH,
    MAX_POLL_OPTIONS,
    ChatMessageRead,
    ConversationThemeUpdate,
    GroupConversationCreate,
    GroupConversationUpdate,
    MessageForwardRequest,
    MessageUpdate,
    ParticipantNicknameUpdate,
    PollCreate,
    PollOptionCreate,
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
    for bad_emoji in ("hello", "<script>", "👍👍", "", "\uFE0F"):
        with pytest.raises(PydanticValidationError):
            ReactionToggle(emoji=bad_emoji)

    assert GroupConversationCreate(title="  Team  ", member_ids=[uuid.uuid4()]).title == "Team"
    assert GroupConversationUpdate(title="  Team 2  ").title == "Team 2"
    assert MessageUpdate(body="  Hello  ").body == "Hello"
    for good_emoji in (ALLOWED_REACTION_EMOJIS[0], "🚀", "❤️‍🔥", "👍🏽", "🇻🇳", "1️⃣"):
        assert ReactionToggle(emoji=good_emoji).emoji == good_emoji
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


def test_new_schema_validators() -> None:
    assert len(ALLOWED_CHAT_THEMES) == 26
    assert ConversationThemeUpdate(theme_key=None).theme_key is None
    assert ConversationThemeUpdate(theme_key="   ").theme_key is None
    assert ConversationThemeUpdate(theme_key="ocean").theme_key == "ocean"
    for extra in ("pride", "tet", "christmas", "halloween", "cyberpunk"):
        assert ConversationThemeUpdate(theme_key=extra).theme_key == extra
    with pytest.raises(PydanticValidationError):
        ConversationThemeUpdate(theme_key="invalid")

    assert ParticipantNicknameUpdate(nickname=None).nickname is None
    assert ParticipantNicknameUpdate(nickname="   ").nickname is None
    assert ParticipantNicknameUpdate(nickname=" Boss ").nickname == "Boss"

    valid_fwd = MessageForwardRequest(conversation_ids=[uuid.uuid4()], user_ids=[])
    assert len(valid_fwd.conversation_ids) == 1
    with pytest.raises(PydanticValidationError):
        MessageForwardRequest(conversation_ids=[], user_ids=[])
    with pytest.raises(PydanticValidationError):
        MessageForwardRequest(
            conversation_ids=[uuid.uuid4() for _ in range(MAX_FORWARD_TARGETS)],
            user_ids=[uuid.uuid4()],
        )


async def test_pin_forward_and_5mb_cap_service_edges(monkeypatch: pytest.MonkeyPatch) -> None:
    actor = _user(name="Actor")
    conv_id = uuid.uuid4()
    conv = ChatConversation(id=conv_id, kind="direct", created_by_id=actor.id)
    part = ChatParticipant(conversation_id=conv_id, user_id=actor.id, role="member")

    session = AsyncMock()
    session.add = Mock()
    session.flush = AsyncMock()
    session.delete = AsyncMock()
    session.get = AsyncMock(return_value=None)
    session.execute = AsyncMock(
        return_value=SimpleNamespace(scalar_one_or_none=lambda: None, all=lambda: [])
    )
    session.scalars = AsyncMock(return_value=SimpleNamespace(all=lambda: []))

    svc = MessageService(session)
    monkeypatch.setattr(svc, "require_enabled", AsyncMock())

    # pin / unpin / forward missing message -> NotFoundError
    with pytest.raises(NotFoundError):
        await svc.pin_message(actor, uuid.uuid4())
    with pytest.raises(NotFoundError):
        await svc.unpin_message(actor, uuid.uuid4())
    with pytest.raises(NotFoundError):
        await svc.forward_message(
            actor, uuid.uuid4(), conversation_ids=[conv_id], user_ids=[], storage=AsyncMock()
        )

    # pin / forward deleted or system message -> BadRequestError
    sys_msg = ChatMessage(
        id=uuid.uuid4(), conversation_id=conv_id, sender_id=actor.id, kind="system", body=""
    )
    session.get = AsyncMock(return_value=sys_msg)
    monkeypatch.setattr(svc, "_get_active_participant", AsyncMock(return_value=(conv, part)))
    with pytest.raises(BadRequestError):
        await svc.pin_message(actor, sys_msg.id)
    with pytest.raises(BadRequestError):
        await svc.forward_message(
            actor, sys_msg.id, conversation_ids=[conv_id], user_ids=[], storage=AsyncMock()
        )

    # _hydrate_pinned_rows empty & pinned_by_id=None edge
    assert await svc._hydrate_pinned_rows([], viewer=actor) == []
    text_msg = ChatMessage(
        id=uuid.uuid4(), conversation_id=conv_id, sender_id=actor.id, kind="text", body="Pin me"
    )
    orphan_pin = ChatPinnedMessage(
        id=uuid.uuid4(),
        conversation_id=conv_id,
        message_id=text_msg.id,
        pinned_by_id=None,
        created_at=datetime.now(UTC),
    )
    monkeypatch.setattr(
        svc,
        "_hydrate_messages",
        AsyncMock(
            return_value=[
                ChatMessageRead(
                    id=text_msg.id,
                    conversation_id=conv_id,
                    sender_id=actor.id,
                    sender=None,
                    kind="text",
                    body="Pin me",
                    system_event=None,
                    reply_to_id=None,
                    reply_to=None,
                    shared_page=None,
                    link_preview=None,
                    attachments=[],
                    reactions=[],
                    mentions=[],
                    is_pinned=True,
                    is_forwarded=False,
                    edited_at=None,
                    deleted_at=None,
                    created_at=datetime.now(UTC),
                )
            ]
        ),
    )
    hydrated_pins = await svc._hydrate_pinned_rows([(orphan_pin, text_msg)], viewer=actor)
    assert hydrated_pins[0].pinned_by is None

    # forward_message edge errors: empty target_pairs, duplicate dedupe, >MAX_FORWARD_TARGETS, storage rollback
    session.get = AsyncMock(return_value=text_msg)
    with pytest.raises(BadRequestError):
        await svc.forward_message(
            actor, text_msg.id, conversation_ids=[], user_ids=[], storage=AsyncMock()
        )
    many_cids = [uuid.uuid4() for _ in range(MAX_FORWARD_TARGETS + 1)]
    with pytest.raises(BadRequestError):
        await svc.forward_message(
            actor, text_msg.id, conversation_ids=many_cids, user_ids=[], storage=AsyncMock()
        )

    # Duplicate conversation_ids + duplicate via user_ids -> deduplicated, storage failure cleans up
    conv2_id = uuid.uuid4()
    conv2 = ChatConversation(id=conv2_id, kind="direct", created_by_id=actor.id)
    part2 = ChatParticipant(conversation_id=conv2_id, user_id=actor.id, role="member")
    dm_target_id = uuid.uuid4()
    monkeypatch.setattr(
        svc,
        "_get_active_participant",
        AsyncMock(side_effect=[(conv, part), (conv, part), (conv2, part2), (conv2, part2)]),
    )
    monkeypatch.setattr(
        svc,
        "get_or_create_direct",
        AsyncMock(return_value=SimpleNamespace(id=conv2_id)),
    )
    att = ChatAttachment(
        id=uuid.uuid4(),
        message_id=text_msg.id,
        conversation_id=conv_id,
        filename="a.txt",
        content_type="text/plain",
        object_key="orig/key",
        size_bytes=3,
        is_image=False,
    )
    session.scalars = AsyncMock(return_value=SimpleNamespace(all=lambda: [att]))
    failing_storage = AsyncMock()
    failing_storage.get = AsyncMock(return_value=b"abc")
    failing_storage.put = AsyncMock(side_effect=[None, ServiceUnavailableError("boom")])
    failing_storage.delete = AsyncMock()

    with pytest.raises(ServiceUnavailableError):
        await svc.forward_message(
            actor,
            text_msg.id,
            conversation_ids=[conv_id, conv_id, conv2_id],
            user_ids=[dm_target_id],
            storage=failing_storage,
        )
    failing_storage.delete.assert_awaited_once()

    # Service enforces 5 MB chat cap even if SiteSettings max_upload_size_mb is 50
    monkeypatch.setattr(
        "app.modules.messages.service.SiteSettingsService.get_effective",
        AsyncMock(
            return_value=SimpleNamespace(
                chat_enabled=True,
                allowed_attachment_types=["png"],
                max_upload_size_bytes=50 * 1024 * 1024,
                max_upload_size_mb=50,
            )
        ),
    )
    monkeypatch.setattr(svc, "_get_active_participant", AsyncMock(return_value=(conv, part)))
    with pytest.raises(PayloadTooLargeError):
        await svc.send_message(
            actor,
            conv_id,
            files=[
                UploadedChatFile("big.png", "image/png", b"x" * (MAX_CHAT_ATTACHMENT_BYTES + 1))
            ],
        )


async def test_security_upload_sniffing_pin_cap_and_stream_revocation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Magic-byte sniffing & MIME normalization
    assert _normalize_mime(None) == "application/octet-stream"
    assert _normalize_mime("TEXT/HTML; charset=utf-8") == "text/html"
    assert _detect_image_mime(b"\xff\xd8\xff\xe0abc") == "image/jpeg"
    assert _detect_image_mime(b"\x89PNG\r\n\x1a\nabc") == "image/png"
    assert _detect_image_mime(b"GIF89aabc") == "image/gif"
    assert _detect_image_mime(b"RIFF\x12\x00\x00\x00WEBPabc") == "image/webp"
    assert _detect_image_mime(b"<html>nope</html>") is None

    actor = _user(name="SecActor")
    conv_id = uuid.uuid4()
    grp = ChatConversation(id=conv_id, kind="group", created_by_id=actor.id)
    admin_part = ChatParticipant(conversation_id=conv_id, user_id=actor.id, role="admin")

    session = AsyncMock()
    session.add = Mock()
    session.flush = AsyncMock()
    svc = MessageService(session)
    monkeypatch.setattr(svc, "require_enabled", AsyncMock())
    monkeypatch.setattr(svc, "_get_active_participant", AsyncMock(return_value=(grp, admin_part)))

    # Group avatar rejects spoofed PNG bytes
    with pytest.raises(UnsupportedMediaTypeError):
        await svc.upload_group_avatar(
            actor, conv_id, content_type="image/png", data=b"<svg/>not-png", storage=AsyncMock()
        )

    # Active web/executable extensions & MIME types rejected even with wildcard allowlist
    monkeypatch.setattr(
        "app.modules.messages.service.SiteSettingsService.get_effective",
        AsyncMock(
            return_value=SimpleNamespace(
                chat_enabled=True,
                allowed_attachment_types=["*"],
                max_upload_size_bytes=5 * 1024 * 1024,
                max_upload_size_mb=5,
            )
        ),
    )
    for bad_file in (
        UploadedChatFile("x.html", "text/plain", b"<script>1</script>"),
        UploadedChatFile("x.js", "application/javascript", b"alert(1)"),
        UploadedChatFile("x.bin", "text/html; charset=utf-8", b"plain"),
    ):
        with pytest.raises(UnsupportedMediaTypeError):
            await svc.send_message(actor, conv_id, files=[bad_file])

    # Pin cap enforced at MAX_PINS_PER_CONVERSATION
    pin_target = ChatMessage(
        id=uuid.uuid4(), conversation_id=conv_id, sender_id=actor.id, kind="text", body="Pin"
    )
    session.get = AsyncMock(return_value=pin_target)
    session.execute = AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: None))
    session.scalar = AsyncMock(return_value=MAX_PINS_PER_CONVERSATION)
    with pytest.raises(BadRequestError):
        await svc.pin_message(actor, pin_target.id)

    # Stream emits auth_revoked when session fails check on keepalive AND when token expires
    monkeypatch.setattr(messages_api, "_STREAM_KEEPALIVE_SECONDS", 0.01)
    monkeypatch.setattr(messages_api.rate_limit, "enforce", AsyncMock())
    monkeypatch.setattr(messages_api.presence, "mark_online", AsyncMock(return_value=True))
    monkeypatch.setattr(messages_api.presence, "refresh_online", AsyncMock())
    monkeypatch.setattr(messages_api.presence, "mark_offline", AsyncMock(return_value=True))

    async def slow_stream(_uid: uuid.UUID):
        await asyncio.sleep(0.05)
        yield json.dumps({"type": "message.new"})

    fake_stream_session = AsyncMock()
    fake_stream_session.__aenter__ = AsyncMock(return_value=fake_stream_session)
    fake_stream_session.__aexit__ = AsyncMock(return_value=False)
    monkeypatch.setattr(messages_api, "get_session_factory", lambda: lambda: fake_stream_session)
    monkeypatch.setattr(messages_api.AuthService, "get_active_user", AsyncMock(return_value=actor))
    monkeypatch.setattr(MessageService, "list_partner_ids", AsyncMock(return_value=[uuid.uuid4()]))
    monkeypatch.setattr(messages_api.broker, "subscribe_user", slow_stream)
    monkeypatch.setattr(messages_api.broker, "publish_to_users", AsyncMock())

    # 1) Keepalive passes first check, then fails second check when session is revoked -> auth_revoked
    monkeypatch.setattr(
        messages_api,
        "decode_token_identity",
        lambda _t: SimpleNamespace(
            subject=actor.id,
            jti="jti",
            impersonator=None,
            expires_at=datetime.now(UTC) + timedelta(minutes=5),
        ),
    )
    from app.core.exceptions import AuthenticationError

    monkeypatch.setattr(
        messages_api.SessionService,
        "require_active",
        AsyncMock(side_effect=[None, AuthenticationError("revoked")]),
    )
    fake_req = SimpleNamespace(headers={"Authorization": "Bearer tok"}, cookies={})
    resp = await messages_api.stream_events(fake_req)  # type: ignore[arg-type]
    frames = [chunk async for chunk in resp.body_iterator]
    assert any("connected" in f for f in frames)
    assert any("auth_revoked" in f for f in frames)
    assert str(actor.id) not in messages_api.broker._active_streams

    # 2) Expired token detected immediately on keepalive AND right before frame yield
    async def immediate_stream(_uid: uuid.UUID):
        yield json.dumps({"type": "message.new"})

    monkeypatch.setattr(messages_api.broker, "subscribe_user", immediate_stream)
    monkeypatch.setattr(messages_api.SessionService, "require_active", AsyncMock())
    monkeypatch.setattr(
        messages_api,
        "decode_token_identity",
        lambda _t: SimpleNamespace(
            subject=actor.id,
            jti="jti",
            impersonator=None,
            expires_at=datetime.now(UTC) - timedelta(seconds=1),
        ),
    )
    resp2 = await messages_api.stream_events(fake_req)  # type: ignore[arg-type]
    frames2 = [chunk async for chunk in resp2.body_iterator]
    assert any("auth_revoked" in f for f in frames2)
    assert not any("message.new" in f for f in frames2)

    # Also test keepalive branch with past expiry
    async def slow_stream2(_uid: uuid.UUID):
        await asyncio.sleep(0.05)
        yield json.dumps({"type": "noop"})

    monkeypatch.setattr(messages_api.broker, "subscribe_user", slow_stream2)
    resp3 = await messages_api.stream_events(fake_req)  # type: ignore[arg-type]
    frames3 = [chunk async for chunk in resp3.body_iterator]
    assert any("auth_revoked" in f for f in frames3)

    # Valid keepalive cycle followed by normal event & graceful exit
    monkeypatch.setattr(
        messages_api,
        "decode_token_identity",
        lambda _t: SimpleNamespace(
            subject=actor.id,
            jti="jti",
            impersonator=None,
            expires_at=datetime.now(UTC) + timedelta(minutes=5),
        ),
    )
    resp4 = await messages_api.stream_events(fake_req)  # type: ignore[arg-type]
    frames4 = [chunk async for chunk in resp4.body_iterator]
    assert any(": keepalive" in f for f in frames4)
    assert any("noop" in f for f in frames4)


def test_poll_schema_validators() -> None:
    valid = PollCreate(
        question="  Lunch today?  ",
        options=["  Pho ", "pho", "Banh mi", "  "],
        allow_multiple=False,
        allow_add_options=True,
    )
    assert valid.question == "Lunch today?"
    assert valid.options == ["Pho", "Banh mi"]
    assert valid.allow_multiple is False

    with pytest.raises(PydanticValidationError):
        PollCreate(question="   ", options=["A", "B"])
    with pytest.raises(PydanticValidationError):
        PollCreate(question="Q", options=["Same", "same", "  "])
    with pytest.raises(PydanticValidationError):
        PollCreate(question="Q", options=["A", "x" * (MAX_POLL_OPTION_LENGTH + 1)])

    assert PollOptionCreate(text="  Com tam ").text == "Com tam"
    with pytest.raises(PydanticValidationError):
        PollOptionCreate(text="   ")


@pytest.mark.asyncio
async def test_theme_commit_before_publish_and_polls_service_and_routes(
    app,
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    actor = _user(name="Actor")
    member = _user(name="Member")
    conv_id = uuid.uuid4()
    conv = ChatConversation(id=conv_id, kind="group", title="Team", created_by_id=actor.id)
    part_owner = ChatParticipant(conversation_id=conv_id, user_id=actor.id, role="owner")
    part_member = ChatParticipant(conversation_id=conv_id, user_id=member.id, role="member")

    events_order: list[str] = []
    published_calls: list[tuple[list[uuid.UUID], str, dict]] = []

    async def fake_publish(user_ids, event_type, payload):
        events_order.append(f"publish:{event_type}")
        published_calls.append((list(user_ids), event_type, payload))

    async def fake_commit():
        events_order.append("commit")

    monkeypatch.setattr(msg_service_mod, "publish_to_users", fake_publish)

    session = AsyncMock()
    session.add = Mock()
    session.add_all = Mock()
    session.delete = AsyncMock()

    async def fake_flush():
        for call in session.add.call_args_list:
            obj = call.args[0]
            if getattr(obj, "id", None) is None:
                obj.id = uuid.uuid4()
            if getattr(obj, "created_at", None) is None:
                obj.created_at = datetime.now(UTC)

    session.flush = AsyncMock(side_effect=fake_flush)
    session.commit = AsyncMock(side_effect=fake_commit)
    session.execute = AsyncMock(
        return_value=SimpleNamespace(scalar_one_or_none=lambda: None, all=lambda: [])
    )
    session.scalars = AsyncMock(return_value=SimpleNamespace(all=lambda: []))

    svc = MessageService(session)
    monkeypatch.setattr(svc, "require_enabled", AsyncMock())
    monkeypatch.setattr(svc, "_get_active_participant", AsyncMock(return_value=(conv, part_owner)))
    monkeypatch.setattr(svc, "_active_member_ids", AsyncMock(return_value=[actor.id, member.id]))
    monkeypatch.setattr(svc, "_active_member_users", AsyncMock(return_value=[actor, member]))
    monkeypatch.setattr(
        svc,
        "_hydrate_messages",
        AsyncMock(
            return_value=[
                ChatMessageRead(
                    id=uuid.uuid4(),
                    conversation_id=conv_id,
                    sender_id=actor.id,
                    sender=None,
                    kind="system",
                    body="",
                    system_event={"action": "theme_changed", "theme_key": "ocean"},
                    created_at=datetime.now(UTC),
                )
            ]
        ),
    )
    monkeypatch.setattr(
        svc,
        "_hydrate_conversations",
        AsyncMock(return_value=[SimpleNamespace(id=conv_id, theme_key="ocean")]),
    )

    updated_conv = await svc.update_theme(actor, conv_id, theme_key="ocean")
    assert updated_conv.theme_key == "ocean"
    assert events_order[0] == "commit"
    assert events_order[1] == "publish:conversation.updated"
    assert published_calls[0][2]["theme_key"] == "ocean"

    # Real _hydrate_messages with poll + options + votes
    msg_id = uuid.uuid4()
    poll_id = uuid.uuid4()
    opt1_id = uuid.uuid4()
    opt2_id = uuid.uuid4()
    msg_obj = ChatMessage(
        id=msg_id,
        conversation_id=conv_id,
        sender_id=actor.id,
        kind="text",
        body="Best editor?",
        created_at=datetime.now(UTC),
    )
    poll_obj = ChatPoll(
        id=poll_id,
        message_id=msg_id,
        conversation_id=conv_id,
        question="Best editor?",
        allow_multiple=False,
        allow_add_options=True,
        is_closed=False,
        closed_at=None,
    )
    opt1 = ChatPollOption(id=opt1_id, poll_id=poll_id, text="Neovim", position=0)
    opt2 = ChatPollOption(id=opt2_id, poll_id=poll_id, text="VS Code", position=1)
    vote1 = ChatPollVote(id=uuid.uuid4(), poll_id=poll_id, option_id=opt1_id, user_id=actor.id)
    vote2 = ChatPollVote(id=uuid.uuid4(), poll_id=poll_id, option_id=opt2_id, user_id=member.id)

    svc_real = MessageService(session)
    monkeypatch.setattr(svc_real, "require_enabled", AsyncMock())
    monkeypatch.setattr(msg_service_mod, "resolve_presence", AsyncMock(return_value={}))
    session.scalars = AsyncMock(
        side_effect=[
            SimpleNamespace(all=lambda: []),  # attachments
            SimpleNamespace(all=lambda: []),  # reactions
            SimpleNamespace(all=lambda: []),  # pinned
            SimpleNamespace(all=lambda: [poll_obj]),  # polls
            SimpleNamespace(all=lambda: [opt1, opt2]),  # poll options
            SimpleNamespace(all=lambda: [vote1, vote2]),  # poll votes
            SimpleNamespace(all=lambda: [actor, member]),  # users
        ]
    )
    hydrated_list = await svc_real._hydrate_messages([msg_obj], viewer=actor)  # type: ignore[arg-type]
    assert hydrated_list[0].poll is not None
    assert hydrated_list[0].poll.total_votes == 2
    assert hydrated_list[0].poll.total_voters == 2
    assert hydrated_list[0].poll.options[0].voted_by_me is True
    assert hydrated_list[0].poll.options[1].voted_by_me is False

    # Poll create / vote / add option / close & permission errors
    fake_poll_msg = ChatMessageRead(
        id=msg_id,
        conversation_id=conv_id,
        sender_id=actor.id,
        sender=None,
        kind="text",
        body="Q?",
        poll=hydrated_list[0].poll,
        created_at=datetime.now(UTC),
    )
    monkeypatch.setattr(svc_real, "_get_active_participant", AsyncMock(return_value=(conv, part_owner)))
    monkeypatch.setattr(svc_real, "_active_member_users", AsyncMock(return_value=[actor, member]))
    monkeypatch.setattr(svc_real, "_hydrate_messages", AsyncMock(return_value=[fake_poll_msg]))

    with pytest.raises(BadRequestError):
        await svc_real.create_poll(actor, conv_id, question="   ", options=["A", "B"])
    with pytest.raises(BadRequestError):
        await svc_real.create_poll(actor, conv_id, question="Q?", options=["OnlyOne", "onlyone"])

    created_poll = await svc_real.create_poll(
        actor, conv_id, question="Best editor?", options=["Neovim", "VS Code"], allow_multiple=False
    )
    assert created_poll.poll is not None

    # Vote toggle off & switch on single-choice poll
    session.get = AsyncMock(side_effect=[poll_obj, msg_obj, opt1])
    session.execute = AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: vote1))
    await svc_real.toggle_poll_vote(actor, poll_id, option_id=opt1_id)
    session.delete.assert_awaited_with(vote1)

    session.get = AsyncMock(side_effect=[poll_obj, msg_obj, opt2])
    session.execute = AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: None))
    await svc_real.toggle_poll_vote(actor, poll_id, option_id=opt2_id)

    # Vote invalid option -> NotFoundError
    session.get = AsyncMock(side_effect=[poll_obj, msg_obj, None])
    with pytest.raises(NotFoundError):
        await svc_real.toggle_poll_vote(actor, poll_id, option_id=uuid.uuid4())

    # Add option duplicate / max / disallowed / success
    session.get = AsyncMock(side_effect=[poll_obj, msg_obj])
    session.scalars = AsyncMock(return_value=SimpleNamespace(all=lambda: [opt1, opt2]))
    with pytest.raises(BadRequestError):
        await svc_real.add_poll_option(actor, poll_id, text="neovim")

    session.get = AsyncMock(side_effect=[poll_obj, msg_obj])
    session.scalars = AsyncMock(
        return_value=SimpleNamespace(
            all=lambda: [
                ChatPollOption(id=uuid.uuid4(), poll_id=poll_id, text=f"O{i}", position=i)
                for i in range(MAX_POLL_OPTIONS)
            ]
        )
    )
    with pytest.raises(BadRequestError):
        await svc_real.add_poll_option(actor, poll_id, text="Overflow")

    session.get = AsyncMock(side_effect=[poll_obj, msg_obj])
    session.scalars = AsyncMock(return_value=SimpleNamespace(all=lambda: [opt1, opt2]))
    await svc_real.add_poll_option(actor, poll_id, text="Emacs")

    # Non-creator member cannot close poll -> PermissionDeniedError
    member_msg = ChatMessage(
        id=msg_id, conversation_id=conv_id, sender_id=actor.id, kind="text", body="Q?"
    )
    monkeypatch.setattr(svc_real, "_get_active_participant", AsyncMock(return_value=(conv, part_member)))
    session.get = AsyncMock(side_effect=[poll_obj, member_msg])
    with pytest.raises(PermissionDeniedError):
        await svc_real.close_poll(member, poll_id)

    # Creator closes poll -> is_closed=True & subsequent votes rejected
    monkeypatch.setattr(svc_real, "_get_active_participant", AsyncMock(return_value=(conv, part_owner)))
    session.get = AsyncMock(side_effect=[poll_obj, member_msg])
    await svc_real.close_poll(actor, poll_id)
    assert poll_obj.is_closed is True

    session.get = AsyncMock(side_effect=[poll_obj, member_msg])
    with pytest.raises(BadRequestError):
        await svc_real.toggle_poll_vote(actor, poll_id, option_id=opt1_id)

    # Disallowed add option error
    no_add_poll = ChatPoll(
        id=poll_id,
        message_id=msg_id,
        conversation_id=conv_id,
        question="Closed?",
        allow_multiple=True,
        allow_add_options=False,
        is_closed=False,
    )
    session.get = AsyncMock(side_effect=[no_add_poll, member_msg])
    with pytest.raises(PermissionDeniedError):
        await svc_real.add_poll_option(actor, poll_id, text="New")

    # Router endpoint smoke tests
    app.dependency_overrides[get_current_user] = lambda: actor
    app.dependency_overrides[get_db] = lambda: session
    app.dependency_overrides[get_impersonator] = lambda: None
    monkeypatch.setattr(messages_api.rate_limit, "enforce", AsyncMock())
    monkeypatch.setattr(MessageService, "create_poll", AsyncMock(return_value=fake_poll_msg))
    monkeypatch.setattr(MessageService, "toggle_poll_vote", AsyncMock(return_value=fake_poll_msg))
    monkeypatch.setattr(MessageService, "add_poll_option", AsyncMock(return_value=fake_poll_msg))
    monkeypatch.setattr(MessageService, "close_poll", AsyncMock(return_value=fake_poll_msg))
    try:
        r1 = await client.post(
            f"/api/v1/messages/conversations/{conv_id}/polls",
            json={"question": "Q?", "options": ["A", "B"]},
        )
        assert r1.status_code == 201
        r2 = await client.post(
            f"/api/v1/messages/polls/{poll_id}/vote",
            json={"option_id": str(opt1_id)},
        )
        assert r2.status_code == 200
        r3 = await client.post(
            f"/api/v1/messages/polls/{poll_id}/options",
            json={"text": "C"},
        )
        assert r3.status_code == 201
        r4 = await client.post(f"/api/v1/messages/polls/{poll_id}/close")
        assert r4.status_code == 200
    finally:
        app.dependency_overrides.clear()


async def test_group_all_mentions_resolution_hydration_and_notifications(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    actor = _user(name="Alice")
    bob = _user(name="Bob")
    carol = _user(name="Carol")
    inactive = SimpleNamespace(
        id=uuid.uuid4(),
        username="inactive",
        full_name="Inactive",
        is_active=False,
    )
    members = [actor, bob, carol, inactive]

    # Direct messages do not expand @all / @everyone
    assert ALL_MENTION_TOKENS == frozenset({"all", "everyone"})
    assert _resolve_mentioned_members(
        "Ping @all and @everyone and @bob",
        members,
        exclude_user_id=actor.id,
        is_group=False,
    ) == [bob]

    # Group messages expand @all and @everyone to every other active member
    assert _resolve_mentioned_members(
        "Hello @all!",
        members,
        exclude_user_id=actor.id,
        is_group=True,
    ) == [bob, carol]
    assert _resolve_mentioned_members(
        "Hello @everyone!",
        members,
        exclude_user_id=actor.id,
        is_group=True,
    ) == [bob, carol]

    # _notify_mentions deduplicates across edits (@bob -> @all notifies only carol)
    notify_calls: list[uuid.UUID] = []

    async def _fake_notify(
        _session: object,
        user_id: uuid.UUID,
        _kind: str,
        **_kwargs: object,
    ) -> None:
        notify_calls.append(user_id)

    monkeypatch.setattr(msg_service_mod, "notify", _fake_notify)

    session = AsyncMock()
    svc = MessageService(session)
    grp_conv = ChatConversation(
        id=uuid.uuid4(),
        kind="group",
        title="DevOps",
        created_by_id=actor.id,
    )
    await svc._notify_mentions(grp_conv, actor, "Hey @all team!", members)
    assert notify_calls == [bob.id, carol.id]

    notify_calls.clear()
    await svc._notify_mentions(
        grp_conv,
        actor,
        "Hey @all team!",
        members,
        previous_body="Hey @bob!",
    )
    assert notify_calls == [carol.id]

    notify_calls.clear()
    await svc._notify_mentions(
        grp_conv,
        actor,
        "Hey @all updated!",
        members,
        previous_body="Hey @all!",
    )
    assert notify_calls == []

    # _hydrate_messages keeps @all/@everyone for group chats and drops for DMs
    dm_conv_id = uuid.uuid4()
    grp_msg = ChatMessage(
        id=uuid.uuid4(),
        conversation_id=grp_conv.id,
        sender_id=actor.id,
        kind="text",
        body="Hi @all and @bob",
        created_at=datetime.now(UTC),
    )
    dm_msg = ChatMessage(
        id=uuid.uuid4(),
        conversation_id=dm_conv_id,
        sender_id=actor.id,
        kind="text",
        body="Hi @all and @bob",
        created_at=datetime.now(UTC),
    )
    monkeypatch.setattr(svc, "require_enabled", AsyncMock())
    monkeypatch.setattr(msg_service_mod, "resolve_presence", AsyncMock(return_value={}))
    session.execute = AsyncMock(
        return_value=SimpleNamespace(
            all=lambda: [
                (grp_conv.id, "alice", "group"),
                (grp_conv.id, "bob", "group"),
                (dm_conv_id, "alice", "direct"),
                (dm_conv_id, "bob", "direct"),
            ]
        )
    )
    session.scalars = AsyncMock(
        side_effect=[
            SimpleNamespace(all=lambda: []),  # attachments
            SimpleNamespace(all=lambda: []),  # reactions
            SimpleNamespace(all=lambda: []),  # pinned
            SimpleNamespace(all=lambda: []),  # polls
            SimpleNamespace(all=lambda: [actor, bob]),  # users
        ]
    )
    hydrated = await svc._hydrate_messages([grp_msg, dm_msg], viewer=actor)  # type: ignore[arg-type]
    assert hydrated[0].mentions == ["all", "bob"]
    assert hydrated[1].mentions == ["bob"]


async def test_list_links_and_router_handler(monkeypatch: pytest.MonkeyPatch) -> None:
    conv_id = uuid.uuid4()
    alice = SimpleNamespace(
        id=uuid.uuid4(),
        username="alice",
        full_name="Alice Nguyen",
        avatar_url=None,
        avatar_content_type=None,
        avatar_crop=None,
        avatar_updated_at=None,
        status_emoji="",
        status_text="",
        status_expires_at=None,
        welcome_effect="",
    )
    msg_multi = ChatMessage(
        id=uuid.uuid4(),
        conversation_id=conv_id,
        sender_id=alice.id,
        kind="text",
        body="See https://example.com/one and https://example.com/two",
        link_preview={
            "url": "https://example.com/one",
            "title": "Example One",
            "description": "Desc",
            "image_url": "https://example.com/thumb.png",
            "site_name": "Example",
            "favicon_url": "https://example.com/favicon.ico",
        },
        created_at=datetime.now(UTC),
    )
    msg_preview_only = ChatMessage(
        id=uuid.uuid4(),
        conversation_id=conv_id,
        sender_id=None,
        kind="text",
        body="Check link",
        link_preview={"url": "https://example.com/fallback", "title": "Fallback"},
        created_at=datetime.now(UTC) - timedelta(minutes=1),
    )

    session = AsyncMock()
    svc = MessageService(session)
    monkeypatch.setattr(svc, "require_enabled", AsyncMock())
    monkeypatch.setattr(svc, "_get_active_participant", AsyncMock())
    monkeypatch.setattr(msg_service_mod, "resolve_presence", AsyncMock(return_value={}))
    session.scalars = AsyncMock(
        side_effect=[
            SimpleNamespace(all=lambda: [msg_multi, msg_preview_only]),
            SimpleNamespace(all=lambda: [alice]),
            SimpleNamespace(all=lambda: []),
        ]
    )

    links = await svc.list_links(alice, conv_id, limit=10, offset=0)  # type: ignore[arg-type]
    assert [link.url for link in links] == [
        "https://example.com/one",
        "https://example.com/two",
        "https://example.com/fallback",
    ]
    assert links[0].title == "Example One"
    assert links[0].sender is not None and links[0].sender.username == "alice"
    assert links[1].title is None
    assert links[2].title == "Fallback"
    assert links[2].sender is None

    # Empty message result skips user/presence lookup cleanly
    empty_links = await svc.list_links(alice, conv_id)  # type: ignore[arg-type]
    assert empty_links == []

    # FastAPI router handler delegates to MessageService.list_links
    fake_svc = SimpleNamespace(list_links=AsyncMock(return_value=links))
    monkeypatch.setattr(messages_api, "MessageService", lambda _db: fake_svc)
    routed = await messages_api.list_conversation_links(
        conv_id,
        alice,  # type: ignore[arg-type]
        session,
        None,
        limit=20,
        offset=0,
    )
    assert routed == links
    fake_svc.list_links.assert_awaited_once_with(alice, conv_id, limit=20, offset=0)


async def test_chat_attachment_object_key_sanitized_for_unicode_and_long_names(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    actor = _user(name="Alice")
    conv_id = uuid.uuid4()
    conv = ChatConversation(id=conv_id, kind="direct", created_by_id=actor.id)
    part = ChatParticipant(conversation_id=conv_id, user_id=actor.id, role="member")

    session = AsyncMock()
    session.add = Mock()
    svc = MessageService(session)
    monkeypatch.setattr(svc, "require_enabled", AsyncMock())
    monkeypatch.setattr(svc, "_get_active_participant", AsyncMock(return_value=(conv, part)))
    monkeypatch.setattr(svc, "_active_member_users", AsyncMock(return_value=[actor]))
    monkeypatch.setattr(svc, "_broadcast_message_event", AsyncMock())
    monkeypatch.setattr(
        "app.modules.messages.service.SiteSettingsService.get_effective",
        AsyncMock(
            return_value=SimpleNamespace(
                allowed_attachment_types=["*"],
                max_upload_size_bytes=5_000_000,
                max_upload_size_mb=5,
            )
        ),
    )

    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
    original_name = "Ảnh chụp màn hình dài " + ("a" * 160) + ".png"

    monkeypatch.setattr(
        svc,
        "_hydrate_messages",
        AsyncMock(return_value=[SimpleNamespace(id=uuid.uuid4())]),
    )
    storage = AsyncMock()
    storage.put = AsyncMock()

    await svc.send_message(
        actor,
        conv_id,
        files=[UploadedChatFile(original_name, "image/png", png_bytes)],
        storage=storage,
    )
    added_attachments = [
        call.args[0] for call in session.add.call_args_list if isinstance(call.args[0], ChatAttachment)
    ]
    assert len(added_attachments) == 1
    assert added_attachments[0].filename == original_name
    put_key = storage.put.await_args.args[0]
    filename_segment = put_key.rsplit("/", 1)[-1]
    assert filename_segment.isascii()
    assert filename_segment.endswith(".png")
    assert len(filename_segment) <= 120


def test_a_reaction_of_someone_no_longer_found_counts_but_names_nobody() -> None:
    alice, gone = _user(), uuid.uuid4()
    reactions = [SimpleNamespace(emoji="👍", user_id=uid) for uid in (alice.id, gone)]

    [summary] = MessageService(Mock())._group_reactions(
        reactions,  # type: ignore[arg-type]
        {alice.id: alice},  # type: ignore[dict-item]
        viewer_id=alice.id,
    )

    assert (summary.count, summary.reacted_by_me) == (2, True)
    assert [reactor.username for reactor in summary.users] == ["alice"]


@pytest.mark.asyncio
async def test_a_vote_of_someone_no_longer_found_counts_but_names_nobody(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    alice, gone = _user(), uuid.uuid4()
    message = ChatMessage(
        id=uuid.uuid4(),
        conversation_id=uuid.uuid4(),
        sender_id=alice.id,
        kind="text",
        body="Lunch?",
        created_at=datetime.now(UTC),
    )
    poll = ChatPoll(
        id=uuid.uuid4(),
        message_id=message.id,
        conversation_id=message.conversation_id,
        question="Lunch?",
        allow_multiple=False,
        allow_add_options=False,
        is_closed=False,
        closed_at=None,
    )
    option = ChatPollOption(id=uuid.uuid4(), poll_id=poll.id, text="Pho", position=0)
    votes = [
        ChatPollVote(id=uuid.uuid4(), poll_id=poll.id, option_id=option.id, user_id=uid)
        for uid in (alice.id, gone)
    ]
    # attachments, reactions, pins, polls, options, votes, users
    rows = [[], [], [], [poll], [option], votes, [alice]]
    session = Mock(
        scalars=AsyncMock(side_effect=[SimpleNamespace(all=lambda found=found: found) for found in rows])
    )
    monkeypatch.setattr(msg_service_mod, "resolve_presence", AsyncMock(return_value={}))

    [read] = await MessageService(session)._hydrate_messages([message], viewer=alice)  # type: ignore[arg-type]

    assert read.poll is not None and read.poll.total_votes == 2
    [pho] = read.poll.options
    assert pho.vote_count == 2 and [voter.username for voter in pho.voters] == ["alice"]
