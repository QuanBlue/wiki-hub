"""REST and SSE endpoints for real-time user-to-user messaging."""

from __future__ import annotations

import asyncio
import contextlib
import json
import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Annotated
from urllib.parse import quote

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from pydantic import ValidationError as PydanticValidationError
from starlette.datastructures import UploadFile as StarletteUploadFile

from app.api.deps import CurrentUser, DbSession, Impersonator, _extract_token
from app.core import rate_limit
from app.core.exceptions import (
    AuthenticationError,
    BadRequestError,
    PayloadTooLargeError,
    PermissionDeniedError,
    ValidationError,
)
from app.core.security import decode_token_identity
from app.db.session import get_session_factory
from app.modules.auth.service import AuthService
from app.modules.auth.sessions import SessionService
from app.modules.messages import broker, presence
from app.modules.messages.link_preview import extract_first_url, unfurl_message_link_preview
from app.modules.messages.service import MAX_GROUP_AVATAR_BYTES, MessageService, UploadedChatFile
from app.schemas.message import (
    MAX_ATTACHMENTS_PER_MESSAGE,
    MAX_CHAT_ATTACHMENT_BYTES,
    MAX_CHAT_ATTACHMENT_MB,
    ChatAttachmentRead,
    ChatConversationRead,
    ChatMessagePage,
    ChatMessageRead,
    ChatPinnedMessageRead,
    ChatReactionSummary,
    ChatSearchHitRead,
    ChatSharedLinkRead,
    ChatSummaryRead,
    ChatUserRead,
    ConversationFilter,
    ConversationMuteUpdate,
    ConversationThemeUpdate,
    DirectConversationCreate,
    GroupConversationCreate,
    GroupConversationUpdate,
    GroupMembersAdd,
    MediaKind,
    MessageCreate,
    MessageForwardRequest,
    MessageUpdate,
    ParticipantNicknameUpdate,
    PollCreate,
    PollOptionCreate,
    PollVoteToggle,
    PresenceHeartbeatRequest,
    PresenceStatusRead,
    ReactionToggle,
    ReadReceiptUpdate,
    TypingUpdate,
)
from app.services.site_settings import SiteSettingsService
from app.services.storage import ObjectStorage, S3ObjectStorage

router = APIRouter(prefix="/messages", tags=["messages"])

_STREAM_KEEPALIVE_SECONDS = 20.0
_MAX_BODY_ERROR_LIMIT = 10_000


def get_storage() -> ObjectStorage:
    return S3ObjectStorage()


StorageDep = Annotated[ObjectStorage, Depends(get_storage)]


def require_not_impersonating(impersonator: Impersonator) -> None:
    """Block private messaging while an administrator is acting as another user."""
    if impersonator is not None:
        raise PermissionDeniedError(
            "Messaging is unavailable while acting as another user.",
            code="impersonation_not_allowed",
        )


NotImpersonating = Annotated[None, Depends(require_not_impersonating)]


def _sse_frame(event_name: str, data: str) -> str:
    return f"event: {event_name}\ndata: {data}\n\n"


def _parse_optional_uuid(raw: str | None, field_name: str) -> uuid.UUID | None:
    if raw is None:
        return None
    stripped = raw.strip()
    if not stripped:
        return None
    try:
        return uuid.UUID(stripped)
    except ValueError as exc:
        raise ValidationError(f"Invalid UUID for {field_name}.") from exc


@router.get("/summary", response_model=ChatSummaryRead, summary="Unread messaging summary")
async def messaging_summary(
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatSummaryRead:
    return await MessageService(session).get_summary(user)


@router.get(
    "/stream",
    summary="Real-time messaging event stream (SSE)",
    response_class=StreamingResponse,
)
async def stream_events(request: Request) -> StreamingResponse:
    """Stream messaging events over Server-Sent Events without holding a DB session."""
    token = _extract_token(request)
    if not token:
        raise AuthenticationError("Authentication is required.")

    async with get_session_factory()() as session:
        identity = decode_token_identity(token)
        if identity.impersonator is not None:
            raise PermissionDeniedError(
                "Messaging is unavailable while acting as another user.",
                code="impersonation_not_allowed",
            )
        await SessionService(session).require_active(
            user_id=identity.subject, token_jti=identity.jti
        )
        user = await AuthService(session).get_active_user(identity.subject)
        svc = MessageService(session)
        await svc.require_enabled()
        user_id = user.id
        token_jti = identity.jti
        token_exp = getattr(identity, "expires_at", None)
        partner_ids = await svc.list_partner_ids(user_id)

    await rate_limit.enforce(f"msg_stream:{user_id}", "30/minute")
    broker.acquire_stream_slot(user_id)

    async def _is_stream_authorized() -> bool:
        if token_exp is not None and datetime.now(UTC) >= token_exp:
            return False
        try:
            async with get_session_factory()() as check_session:
                await SessionService(check_session).require_active(
                    user_id=user_id, token_jti=token_jti
                )
                await AuthService(check_session).get_active_user(user_id)
                await MessageService(check_session).require_enabled()
        except (AuthenticationError, PermissionDeniedError):
            return False
        return True

    async def event_stream() -> AsyncIterator[str]:
        sub = broker.subscribe_user(user_id)
        pending_next: asyncio.Task[str] | None = None
        try:
            became_online = await presence.mark_online(user_id)
            if became_online and partner_ids:
                await broker.publish_to_users(
                    partner_ids,
                    "presence",
                    {
                        "user_id": str(user_id),
                        "is_online": True,
                        "last_active_at": datetime.now(UTC).isoformat(),
                    },
                )

            yield _sse_frame("connected", json.dumps({"type": "connected"}))
            while True:
                if pending_next is None:
                    pending_next = asyncio.create_task(anext(sub))
                done, _ = await asyncio.wait({pending_next}, timeout=_STREAM_KEEPALIVE_SECONDS)
                if not done:
                    if not await _is_stream_authorized():
                        yield _sse_frame("auth_revoked", json.dumps({"type": "auth_revoked"}))
                        return
                    await presence.refresh_online(user_id)
                    yield ": keepalive\n\n"
                    continue
                frame = pending_next.result()
                pending_next = None
                if token_exp is not None and datetime.now(UTC) >= token_exp:
                    yield _sse_frame("auth_revoked", json.dumps({"type": "auth_revoked"}))
                    return
                try:
                    parsed = json.loads(frame)
                    ev_type = str(parsed.get("type") or "message")
                except ValueError:
                    ev_type = "message"
                yield _sse_frame(ev_type, frame)
        except StopAsyncIteration:
            return
        finally:
            if pending_next is not None and not pending_next.done():
                pending_next.cancel()
                with contextlib.suppress(asyncio.CancelledError, StopAsyncIteration):
                    await pending_next
            await sub.aclose()
            became_offline = await presence.mark_offline(user_id)
            if became_offline and partner_ids:
                await broker.publish_to_users(
                    partner_ids,
                    "presence",
                    {
                        "user_id": str(user_id),
                        "is_online": False,
                        "last_active_at": datetime.now(UTC).isoformat(),
                    },
                )
            broker.release_stream_slot(user_id)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )


@router.post(
    "/presence/heartbeat",
    response_model=PresenceStatusRead,
    summary="Refresh online presence for messaging",
)
async def presence_heartbeat(
    payload: PresenceHeartbeatRequest,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> PresenceStatusRead:
    await MessageService(session).require_enabled()
    if payload.active:
        await presence.refresh_online(user.id)
    return PresenceStatusRead(
        user_id=user.id,
        is_online=payload.active,
        last_active_at=datetime.now(UTC),
    )


@router.get("/users", response_model=list[ChatUserRead], summary="Find users to message")
async def search_chat_users(
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    q: str = Query(default="", max_length=128),
    limit: int = Query(default=20, ge=1, le=50),
) -> list[ChatUserRead]:
    await rate_limit.enforce(f"msg_user_search:{user.id}", "60/minute")
    return await MessageService(session).search_users(user, q=q, limit=limit)


@router.get(
    "/conversations",
    response_model=list[ChatConversationRead],
    summary="List conversations",
)
async def list_conversations(
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    q: str = Query(default="", max_length=128),
    filter: ConversationFilter = Query(default="all"),
    limit: int = Query(default=40, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[ChatConversationRead]:
    return await MessageService(session).list_conversations(
        user, q=q, filter_kind=filter, limit=limit, offset=offset
    )


@router.post(
    "/conversations/direct",
    response_model=ChatConversationRead,
    summary="Open or create a 1-1 direct conversation",
)
async def get_or_create_direct_conversation(
    payload: DirectConversationCreate,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatConversationRead:
    await rate_limit.enforce(f"msg_conv_create:{user.id}", "30/minute")
    return await MessageService(session).get_or_create_direct(user, payload.user_id)


@router.post(
    "/conversations/group",
    response_model=ChatConversationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a group conversation",
)
async def create_group_conversation(
    payload: GroupConversationCreate,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatConversationRead:
    await rate_limit.enforce(f"msg_group_create:{user.id}", "10/minute")
    return await MessageService(session).create_group(
        user, title=payload.title, member_ids=payload.member_ids
    )


@router.get(
    "/conversations/{conversation_id}",
    response_model=ChatConversationRead,
    summary="Get a single conversation",
)
async def get_conversation(
    conversation_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatConversationRead:
    return await MessageService(session).get_conversation(user, conversation_id)


@router.patch(
    "/conversations/{conversation_id}",
    response_model=ChatConversationRead,
    summary="Rename a group conversation",
)
async def update_group_conversation(
    conversation_id: uuid.UUID,
    payload: GroupConversationUpdate,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatConversationRead:
    await rate_limit.enforce(f"msg_conv_mutate:{user.id}", "30/minute")
    return await MessageService(session).update_group(user, conversation_id, title=payload.title)


@router.post(
    "/conversations/{conversation_id}/avatar",
    response_model=ChatConversationRead,
    summary="Upload a group conversation avatar",
)
async def upload_group_avatar(
    conversation_id: uuid.UUID,
    file: Annotated[UploadFile, File()],
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    storage: StorageDep,
) -> ChatConversationRead:
    await rate_limit.enforce(f"msg_conv_mutate:{user.id}", "30/minute")
    data = await file.read(MAX_GROUP_AVATAR_BYTES + 1)
    return await MessageService(session).upload_group_avatar(
        user,
        conversation_id,
        content_type=file.content_type or "",
        data=data,
        storage=storage,
    )


@router.get(
    "/conversations/{conversation_id}/avatar",
    summary="Read a group conversation avatar",
)
async def read_group_avatar(
    conversation_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    storage: StorageDep,
) -> Response:
    found = await MessageService(session).read_group_avatar(user, conversation_id, storage)
    if found is None:
        return Response(status_code=status.HTTP_404_NOT_FOUND)
    data, content_type = found
    return Response(
        content=data,
        media_type=content_type,
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )


@router.post(
    "/conversations/{conversation_id}/members",
    response_model=ChatConversationRead,
    summary="Add members to a group conversation",
)
async def add_group_members(
    conversation_id: uuid.UUID,
    payload: GroupMembersAdd,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatConversationRead:
    await rate_limit.enforce(f"msg_conv_mutate:{user.id}", "30/minute")
    return await MessageService(session).add_members(
        user, conversation_id, user_ids=payload.user_ids
    )


@router.delete(
    "/conversations/{conversation_id}/members/{member_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Leave or remove a member from a group conversation",
)
async def remove_group_member(
    conversation_id: uuid.UUID,
    member_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> None:
    await MessageService(session).remove_or_leave_member(user, conversation_id, member_id)


@router.patch(
    "/conversations/{conversation_id}/mute",
    response_model=ChatConversationRead,
    summary="Mute or unmute a conversation",
)
async def mute_conversation(
    conversation_id: uuid.UUID,
    payload: ConversationMuteUpdate,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatConversationRead:
    return await MessageService(session).set_mute(
        user, conversation_id, muted_until=payload.muted_until
    )


@router.patch(
    "/conversations/{conversation_id}/theme",
    response_model=ChatConversationRead,
    summary="Set or reset a conversation's visual theme",
)
async def update_conversation_theme(
    conversation_id: uuid.UUID,
    payload: ConversationThemeUpdate,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatConversationRead:
    await rate_limit.enforce(f"msg_conv_mutate:{user.id}", "30/minute")
    return await MessageService(session).update_theme(
        user, conversation_id, theme_key=payload.theme_key
    )


@router.patch(
    "/conversations/{conversation_id}/participants/{member_id}/nickname",
    response_model=ChatConversationRead,
    summary="Set or clear a participant's nickname in a conversation",
)
async def update_participant_nickname(
    conversation_id: uuid.UUID,
    member_id: uuid.UUID,
    payload: ParticipantNicknameUpdate,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatConversationRead:
    await rate_limit.enforce(f"msg_conv_mutate:{user.id}", "30/minute")
    return await MessageService(session).set_nickname(
        user, conversation_id, member_id, nickname=payload.nickname
    )


@router.get(
    "/conversations/{conversation_id}/pins",
    response_model=list[ChatPinnedMessageRead],
    summary="List pinned messages in a conversation",
)
async def list_pinned_messages(
    conversation_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> list[ChatPinnedMessageRead]:
    return await MessageService(session).list_pinned_messages(user, conversation_id)


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=ChatMessagePage,
    summary="List messages in a conversation",
)
async def list_messages(
    conversation_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    before: uuid.UUID | None = Query(default=None),
    after: uuid.UUID | None = Query(default=None),
    around: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=40, ge=1, le=100),
) -> ChatMessagePage:
    return await MessageService(session).list_messages(
        user,
        conversation_id,
        before_id=before,
        after_id=after,
        around_id=around,
        limit=limit,
    )


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=ChatMessageRead,
    status_code=status.HTTP_201_CREATED,
    summary="Send a message (JSON or multipart with attachments)",
)
async def send_message(
    conversation_id: uuid.UUID,
    request: Request,
    background_tasks: BackgroundTasks,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    storage: StorageDep,
) -> ChatMessageRead:
    svc = MessageService(session)
    await svc.require_enabled()
    await rate_limit.enforce(f"msg_send:{user.id}", "60/minute")

    content_type = (request.headers.get("content-type") or "").lower()
    uploaded_files: list[UploadedChatFile] = []

    if "multipart/form-data" in content_type:
        form = await request.form()
        raw_body = form.get("body")
        body = raw_body if isinstance(raw_body, str) else ""
        raw_reply = form.get("reply_to_id")
        reply_to_id = _parse_optional_uuid(
            raw_reply if isinstance(raw_reply, str) else None, "reply_to_id"
        )
        raw_page = form.get("shared_page_id")
        shared_page_id = _parse_optional_uuid(
            raw_page if isinstance(raw_page, str) else None, "shared_page_id"
        )

        raw_files = [
            entry for entry in form.getlist("files") if isinstance(entry, StarletteUploadFile)
        ]
        if len(raw_files) > MAX_ATTACHMENTS_PER_MESSAGE:
            raise BadRequestError(
                f"You can attach at most {MAX_ATTACHMENTS_PER_MESSAGE} files per message."
            )
        effective = await SiteSettingsService(session).get_effective()
        max_bytes = min(MAX_CHAT_ATTACHMENT_BYTES, effective.max_upload_size_bytes)
        max_mb = min(MAX_CHAT_ATTACHMENT_MB, effective.max_upload_size_mb)
        for entry in raw_files:
            data = await entry.read(max_bytes + 1)
            if len(data) > max_bytes:
                raise PayloadTooLargeError(f"Attachments must be {max_mb} MB or smaller.")
            uploaded_files.append(
                UploadedChatFile(
                    filename=entry.filename,
                    content_type=entry.content_type or "application/octet-stream",
                    data=data,
                )
            )
    else:
        try:
            raw_json = await request.json()
        except ValueError as exc:
            raise BadRequestError("Invalid JSON request body.") from exc
        try:
            payload = MessageCreate.model_validate(raw_json)
        except PydanticValidationError as exc:
            raise ValidationError(str(exc.errors()[0]["msg"])) from exc
        body = payload.body
        reply_to_id = payload.reply_to_id
        shared_page_id = payload.shared_page_id

    result = await svc.send_message(
        user,
        conversation_id,
        body=body,
        reply_to_id=reply_to_id,
        shared_page_id=shared_page_id,
        files=uploaded_files,
        storage=storage,
    )
    if result.shared_page is None and result.link_preview is None:
        url = extract_first_url(result.body)
        if url is not None:
            background_tasks.add_task(unfurl_message_link_preview, result.id, url)
    return result


@router.patch(
    "/messages/{message_id}",
    response_model=ChatMessageRead,
    summary="Edit your message",
)
async def edit_message(
    message_id: uuid.UUID,
    payload: MessageUpdate,
    background_tasks: BackgroundTasks,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatMessageRead:
    await rate_limit.enforce(f"msg_mutate:{user.id}", "60/minute")
    result = await MessageService(session).edit_message(user, message_id, body=payload.body)
    if result.shared_page is None and result.link_preview is None:
        url = extract_first_url(result.body)
        if url is not None:
            background_tasks.add_task(unfurl_message_link_preview, result.id, url)
    return result


@router.delete(
    "/messages/{message_id}",
    response_model=ChatMessageRead,
    summary="Unsend your message",
)
async def unsend_message(
    message_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    storage: StorageDep,
) -> ChatMessageRead:
    await rate_limit.enforce(f"msg_mutate:{user.id}", "60/minute")
    return await MessageService(session).unsend_message(user, message_id, storage=storage)


@router.post(
    "/messages/{message_id}/pin",
    response_model=ChatPinnedMessageRead,
    status_code=status.HTTP_201_CREATED,
    summary="Pin a message inside its conversation",
)
async def pin_message(
    message_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatPinnedMessageRead:
    await rate_limit.enforce(f"msg_mutate:{user.id}", "60/minute")
    return await MessageService(session).pin_message(user, message_id)


@router.delete(
    "/messages/{message_id}/pin",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Unpin a message inside its conversation",
)
async def unpin_message(
    message_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> None:
    await rate_limit.enforce(f"msg_mutate:{user.id}", "60/minute")
    await MessageService(session).unpin_message(user, message_id)


@router.post(
    "/messages/{message_id}/forward",
    response_model=list[ChatMessageRead],
    status_code=status.HTTP_201_CREATED,
    summary="Forward a message to conversations or users",
)
async def forward_message(
    message_id: uuid.UUID,
    payload: MessageForwardRequest,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    storage: StorageDep,
) -> list[ChatMessageRead]:
    await rate_limit.enforce(f"msg_send:{user.id}", "60/minute")
    return await MessageService(session).forward_message(
        user,
        message_id,
        conversation_ids=payload.conversation_ids,
        user_ids=payload.user_ids,
        storage=storage,
    )


@router.put(
    "/messages/{message_id}/reactions",
    response_model=list[ChatReactionSummary],
    summary="Add, switch or remove your emoji reaction on a message",
)
async def toggle_reaction(
    message_id: uuid.UUID,
    payload: ReactionToggle,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> list[ChatReactionSummary]:
    await rate_limit.enforce(f"msg_react:{user.id}", "120/minute")
    return await MessageService(session).toggle_reaction(user, message_id, emoji=payload.emoji)


@router.post(
    "/conversations/{conversation_id}/read",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Mark a conversation read up to a message",
)
async def mark_conversation_read(
    conversation_id: uuid.UUID,
    payload: ReadReceiptUpdate,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> None:
    await MessageService(session).mark_read(user, conversation_id, message_id=payload.message_id)


@router.post(
    "/conversations/{conversation_id}/typing",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Broadcast typing indicator to other conversation members",
)
async def broadcast_typing(
    conversation_id: uuid.UUID,
    payload: TypingUpdate,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> None:
    await rate_limit.enforce(f"msg_typing:{user.id}", "120/minute")
    await MessageService(session).send_typing(user, conversation_id, is_typing=payload.is_typing)


@router.get(
    "/conversations/{conversation_id}/media",
    response_model=list[ChatAttachmentRead],
    summary="List shared images or files in a conversation",
)
async def list_conversation_media(
    conversation_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    kind: MediaKind = Query(default="images"),
    limit: int = Query(default=40, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[ChatAttachmentRead]:
    return await MessageService(session).list_media(
        user, conversation_id, kind=kind, limit=limit, offset=offset
    )


@router.get(
    "/conversations/{conversation_id}/links",
    response_model=list[ChatSharedLinkRead],
    summary="List links shared in a conversation",
)
async def list_conversation_links(
    conversation_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    limit: int = Query(default=40, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[ChatSharedLinkRead]:
    return await MessageService(session).list_links(
        user, conversation_id, limit=limit, offset=offset
    )


@router.get(
    "/attachments/{attachment_id}/content",
    summary="Download or view a chat attachment",
)
async def read_chat_attachment(
    attachment_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    storage: StorageDep,
) -> Response:
    att, data = await MessageService(session).read_attachment(user, attachment_id, storage=storage)
    disposition = "inline" if att.is_image else "attachment"
    safe_media_type = att.content_type if att.is_image else "application/octet-stream"
    encoded_name = quote(att.filename)
    return Response(
        content=data,
        media_type=safe_media_type,
        headers={
            "Content-Disposition": f"{disposition}; filename*=UTF-8''{encoded_name}",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )


@router.get(
    "/search",
    response_model=list[ChatSearchHitRead],
    summary="Search messages across conversations or within one conversation",
)
async def search_messages(
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
    q: str = Query(..., min_length=1, max_length=200),
    conversation_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=25, ge=1, le=50),
) -> list[ChatSearchHitRead]:
    await rate_limit.enforce(f"msg_search:{user.id}", "30/minute")
    return await MessageService(session).search_messages(
        user, q=q, conversation_id=conversation_id, limit=limit
    )


@router.post(
    "/conversations/{conversation_id}/polls",
    response_model=ChatMessageRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a poll inside a conversation",
)
async def create_poll(
    conversation_id: uuid.UUID,
    payload: PollCreate,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatMessageRead:
    await rate_limit.enforce(f"msg_poll_create:{user.id}", "20/minute")
    return await MessageService(session).create_poll(
        user,
        conversation_id,
        question=payload.question,
        options=payload.options,
        allow_multiple=payload.allow_multiple,
        allow_add_options=payload.allow_add_options,
    )


@router.post(
    "/polls/{poll_id}/vote",
    response_model=ChatMessageRead,
    summary="Toggle your vote on a poll option",
)
async def toggle_poll_vote(
    poll_id: uuid.UUID,
    payload: PollVoteToggle,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatMessageRead:
    await rate_limit.enforce(f"msg_poll_vote:{user.id}", "60/minute")
    return await MessageService(session).toggle_poll_vote(
        user,
        poll_id,
        option_id=payload.option_id,
    )


@router.post(
    "/polls/{poll_id}/options",
    response_model=ChatMessageRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add a new option to an open poll",
)
async def add_poll_option(
    poll_id: uuid.UUID,
    payload: PollOptionCreate,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatMessageRead:
    await rate_limit.enforce(f"msg_poll_option:{user.id}", "30/minute")
    return await MessageService(session).add_poll_option(
        user,
        poll_id,
        text=payload.text,
    )


@router.post(
    "/polls/{poll_id}/close",
    response_model=ChatMessageRead,
    summary="Close a poll so no further votes or options are accepted",
)
async def close_poll(
    poll_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    _guard: NotImpersonating,
) -> ChatMessageRead:
    await rate_limit.enforce(f"msg_poll_close:{user.id}", "30/minute")
    return await MessageService(session).close_poll(user, poll_id)
