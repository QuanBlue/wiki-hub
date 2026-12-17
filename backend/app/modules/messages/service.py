"""Business logic for real-time direct & group messaging."""

from __future__ import annotations

import html
import re
import uuid
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal

from sqlalchemy import and_, case, delete, func, or_, select, tuple_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import (
    BadRequestError,
    NotFoundError,
    PayloadTooLargeError,
    PermissionDeniedError,
    ServiceUnavailableError,
    UnsupportedMediaTypeError,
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
    ChatReaction,
)
from app.models.page import WikiPage
from app.models.space import Space
from app.models.user import User
from app.modules.attachments.store import (
    attachment_extension_allowed,
    reject_svg,
    safe_attachment_filename,
    safe_storage_filename,
)
from app.modules.comments.service import extract_mention_names
from app.modules.messages.broker import publish_to_users
from app.modules.messages.link_preview import (
    extract_all_urls,
    extract_first_url,
    get_cached_link_preview,
)
from app.modules.messages.presence import resolve_presence
from app.modules.notifications.service import notify
from app.modules.permissions.service import PermissionService
from app.schemas.message import (
    MAX_ATTACHMENTS_PER_MESSAGE,
    MAX_CHAT_ATTACHMENT_BYTES,
    MAX_CHAT_ATTACHMENT_MB,
    MAX_FORWARD_TARGETS,
    MAX_GROUP_MEMBERS,
    MAX_MESSAGE_LENGTH,
    MAX_PINS_PER_CONVERSATION,
    MAX_POLL_OPTION_LENGTH,
    MAX_POLL_OPTIONS,
    MAX_POLL_QUESTION_LENGTH,
    MIN_POLL_OPTIONS,
    ChatAttachmentRead,
    ChatConversationRead,
    ChatLinkPreviewRead,
    ChatMessagePage,
    ChatMessageRead,
    ChatNasShareRead,
    ChatParticipantRead,
    ChatPinnedMessageRead,
    ChatPollOptionRead,
    ChatPollRead,
    ChatPollVoterRead,
    ChatReactionSummary,
    ChatReactorRead,
    ChatReplyPreview,
    ChatSearchHitRead,
    ChatSharedLinkRead,
    ChatSharedPageRead,
    ChatSummaryRead,
    ChatUserRead,
    ConversationFilter,
    MediaKind,
    ParticipantRole,
)
from app.services.site_settings import SiteSettingsService
from app.services.storage import ObjectStorage

IMAGE_MIME_TYPES = frozenset({"image/jpeg", "image/png", "image/gif", "image/webp"})
GROUP_AVATAR_EXTENSIONS = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
}
_BLOCKED_CHAT_EXTENSIONS = frozenset(
    {".svg", ".svgz", ".html", ".htm", ".xhtml", ".mhtml", ".xml", ".js", ".mjs", ".swf"}
)
_BLOCKED_CHAT_MIME_TYPES = frozenset(
    {
        "image/svg+xml",
        "text/html",
        "application/xhtml+xml",
        "application/xml",
        "text/xml",
        "text/javascript",
        "application/javascript",
        "application/x-shockwave-flash",
    }
)
MAX_GROUP_AVATAR_BYTES = 5 * 1024 * 1024
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_WHITESPACE_RE = re.compile(r"\s+")


def _normalize_mime(raw: str | None) -> str:
    return (raw or "application/octet-stream").split(";", 1)[0].strip().lower() or (
        "application/octet-stream"
    )


def _detect_image_mime(data: bytes) -> str | None:
    """Inspect magic bytes to identify real raster image formats safely."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


@dataclass(slots=True)
class UploadedChatFile:
    """In-memory upload payload validated and persisted by :class:`MessageService`."""

    filename: str | None
    content_type: str
    data: bytes


def _utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def _display_name(user: User) -> str:
    return (user.full_name or "").strip() or user.username


ALL_MENTION_TOKENS: frozenset[str] = frozenset({"all", "everyone"})


def _resolve_mentioned_members(
    body: str,
    members: Sequence[User],
    *,
    exclude_user_id: uuid.UUID | None = None,
    is_group: bool = False,
) -> list[User]:
    """Match distinct ``@username`` (or ``@all``/``@everyone`` in groups) against active members."""
    tokens = extract_mention_names(body)
    if not tokens:
        return []
    active_members = [m for m in members if getattr(m, "is_active", True)]
    if is_group and any(tok in ALL_MENTION_TOKENS for tok in tokens):
        return [m for m in active_members if m.id != exclude_user_id]
    by_username = {m.username.lower(): m for m in active_members}
    found: list[User] = []
    seen_ids: set[uuid.UUID] = set()
    for token in tokens:
        target = by_username.get(token)
        if target is not None and target.id != exclude_user_id and target.id not in seen_ids:
            seen_ids.add(target.id)
            found.append(target)
    return found


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _excerpt_of(content: str, max_len: int = 160) -> str:
    plain = html.unescape(_HTML_TAG_RE.sub(" ", content or ""))
    collapsed = _WHITESPACE_RE.sub(" ", plain).strip()
    if len(collapsed) <= max_len:
        return collapsed
    return collapsed[: max_len - 1].rstrip() + "…"


def _avatar_url_of(user: User) -> str | None:
    if user.avatar_url:
        return user.avatar_url
    if getattr(user, "avatar_object_key", None):
        return f"{settings.api_v1_prefix}/users/{user.id}/avatar"
    return None


def _group_avatar_url(conv: ChatConversation) -> str | None:
    if not conv.avatar_object_key:
        return None
    ts = int(conv.avatar_updated_at.timestamp()) if conv.avatar_updated_at else 0
    return f"{settings.api_v1_prefix}/messages/conversations/{conv.id}/avatar?v={ts}"


def _build_user_read(
    user: User,
    presence_map: dict[uuid.UUID, tuple[bool, datetime | None]],
) -> ChatUserRead:
    is_online, last_active_at = presence_map.get(user.id, (False, None))
    expires = _utc(getattr(user, "status_expires_at", None))
    status_emoji = getattr(user, "status_emoji", "") or ""
    status_text = getattr(user, "status_text", "") or ""
    if expires is not None and expires <= datetime.now(UTC):
        status_emoji = ""
        status_text = ""
        expires = None
    return ChatUserRead(
        id=user.id,
        username=user.username,
        full_name=user.full_name or "",
        avatar_url=_avatar_url_of(user),
        avatar_content_type=getattr(user, "avatar_content_type", None),
        avatar_crop=getattr(user, "avatar_crop", None),
        avatar_updated_at=getattr(user, "avatar_updated_at", None),
        is_online=is_online,
        last_active_at=last_active_at,
        status_emoji=status_emoji,
        status_text=status_text,
        status_expires_at=expires,
        welcome_effect=getattr(user, "welcome_effect", "") or "",
    )


class MessageService:
    """User-to-user direct and group messaging service."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def is_enabled(self) -> bool:
        effective = await SiteSettingsService(self.session).get_effective()
        return bool(effective.chat_enabled)

    async def require_enabled(self) -> None:
        if not await self.is_enabled():
            raise PermissionDeniedError(
                "Messaging is disabled by the workspace administrator.",
                code="chat_disabled",
            )

    async def require_participant(self, conversation_id: uuid.UUID, user: User) -> None:
        """Raise unless ``user`` currently takes part in the conversation."""
        await self._get_active_participant(conversation_id, user.id)

    async def _get_active_participant(
        self, conversation_id: uuid.UUID, user_id: uuid.UUID
    ) -> tuple[ChatConversation, ChatParticipant]:
        conv = await self.session.get(ChatConversation, conversation_id)
        if conv is None:
            raise NotFoundError("Conversation not found.")
        participant = (
            await self.session.execute(
                select(ChatParticipant).where(
                    ChatParticipant.conversation_id == conversation_id,
                    ChatParticipant.user_id == user_id,
                    ChatParticipant.left_at.is_(None),
                )
            )
        ).scalar_one_or_none()
        if participant is None:
            raise PermissionDeniedError("You are not a member of this conversation.")
        return conv, participant

    async def _active_member_ids(self, conversation_id: uuid.UUID) -> list[uuid.UUID]:
        rows = await self.session.scalars(
            select(ChatParticipant.user_id)
            .join(User, User.id == ChatParticipant.user_id)
            .where(
                ChatParticipant.conversation_id == conversation_id,
                ChatParticipant.left_at.is_(None),
                User.is_active.is_(True),
            )
        )
        return list(rows.all())

    async def _active_member_users(self, conversation_id: uuid.UUID) -> list[User]:
        rows = await self.session.scalars(
            select(User)
            .join(ChatParticipant, ChatParticipant.user_id == User.id)
            .where(
                ChatParticipant.conversation_id == conversation_id,
                ChatParticipant.left_at.is_(None),
                User.is_active.is_(True),
            )
        )
        return list(rows.all())

    # ------------------------------------------------------------------
    # Summary & Directory
    # ------------------------------------------------------------------

    async def get_summary(self, user: User) -> ChatSummaryRead:
        if not await self.is_enabled():
            return ChatSummaryRead(chat_enabled=False, unread_conversations=0, unread_messages=0)

        now = datetime.now(UTC)
        rows = (
            await self.session.execute(
                select(
                    ChatParticipant.conversation_id,
                    func.count(ChatMessage.id),
                )
                .join(
                    ChatMessage,
                    and_(
                        ChatMessage.conversation_id == ChatParticipant.conversation_id,
                        ChatMessage.kind == "text",
                        ChatMessage.deleted_at.is_(None),
                        or_(
                            ChatMessage.sender_id.is_(None),
                            ChatMessage.sender_id != user.id,
                        ),
                        or_(
                            ChatParticipant.last_read_at.is_(None),
                            ChatMessage.created_at > ChatParticipant.last_read_at,
                        ),
                    ),
                )
                .where(
                    ChatParticipant.user_id == user.id,
                    ChatParticipant.left_at.is_(None),
                    or_(
                        ChatParticipant.muted_until.is_(None),
                        ChatParticipant.muted_until <= now,
                    ),
                )
                .group_by(ChatParticipant.conversation_id)
            )
        ).all()

        unread_conversations = sum(1 for _cid, cnt in rows if cnt > 0)
        unread_messages = sum(int(cnt) for _cid, cnt in rows if cnt > 0)
        return ChatSummaryRead(
            chat_enabled=True,
            unread_conversations=unread_conversations,
            unread_messages=unread_messages,
        )

    async def search_users(
        self,
        user: User,
        *,
        q: str = "",
        limit: int = 20,
    ) -> list[ChatUserRead]:
        await self.require_enabled()
        stmt = (
            select(User)
            .where(User.is_active.is_(True), User.id != user.id)
            .order_by(User.full_name, User.username)
        )
        term = q.strip().lstrip("@")
        if term:
            like = f"%{_escape_like(term)}%"
            stmt = stmt.where(
                or_(
                    User.username.ilike(like, escape="\\"),
                    User.full_name.ilike(like, escape="\\"),
                )
            )
        users = list((await self.session.scalars(stmt.limit(limit))).all())
        presence = await resolve_presence(self.session, [u.id for u in users])
        return [_build_user_read(u, presence) for u in users]

    async def list_partner_ids(self, user_id: uuid.UUID) -> list[uuid.UUID]:
        """All distinct active users sharing at least one active conversation with ``user_id``."""
        conv_ids_subq = (
            select(ChatParticipant.conversation_id)
            .where(
                ChatParticipant.user_id == user_id,
                ChatParticipant.left_at.is_(None),
            )
            .scalar_subquery()
        )
        rows = await self.session.scalars(
            select(ChatParticipant.user_id)
            .join(User, User.id == ChatParticipant.user_id)
            .where(
                ChatParticipant.conversation_id.in_(conv_ids_subq),
                ChatParticipant.user_id != user_id,
                ChatParticipant.left_at.is_(None),
                User.is_active.is_(True),
            )
            .distinct()
        )
        return list(rows.all())

    # ------------------------------------------------------------------
    # Conversations & Group Management
    # ------------------------------------------------------------------

    async def list_conversations(
        self,
        user: User,
        *,
        q: str = "",
        filter_kind: ConversationFilter = "all",
        limit: int = 40,
        offset: int = 0,
    ) -> list[ChatConversationRead]:
        await self.require_enabled()
        my_parts = list(
            (
                await self.session.scalars(
                    select(ChatParticipant).where(
                        ChatParticipant.user_id == user.id,
                        ChatParticipant.left_at.is_(None),
                    )
                )
            ).all()
        )
        if not my_parts:
            return []

        conv_ids = [p.conversation_id for p in my_parts]
        stmt = select(ChatConversation).where(ChatConversation.id.in_(conv_ids))
        if filter_kind == "groups":
            stmt = stmt.where(ChatConversation.kind == "group")
        stmt = stmt.order_by(
            func.coalesce(ChatConversation.last_message_at, ChatConversation.created_at).desc(),
            ChatConversation.id.desc(),
        )
        conversations = list((await self.session.scalars(stmt)).all())
        hydrated = await self._hydrate_conversations(conversations, viewer=user)

        term = q.strip().lower()
        if term:
            filtered: list[ChatConversationRead] = []
            for item in hydrated:
                if item.title and term in item.title.lower():
                    filtered.append(item)
                    continue
                if any(
                    term in p.user.username.lower()
                    or term in p.user.full_name.lower()
                    or (p.nickname and term in p.nickname.lower())
                    for p in item.participants
                    if p.user.id != user.id
                ):
                    filtered.append(item)
            hydrated = filtered

        if filter_kind == "unread":
            hydrated = [item for item in hydrated if item.unread_count > 0]

        return hydrated[offset : offset + limit]

    async def get_conversation(
        self, user: User, conversation_id: uuid.UUID
    ) -> ChatConversationRead:
        await self.require_enabled()
        conv, _ = await self._get_active_participant(conversation_id, user.id)
        items = await self._hydrate_conversations([conv], viewer=user)
        return items[0]

    async def get_or_create_direct(
        self, user: User, target_user_id: uuid.UUID
    ) -> ChatConversationRead:
        await self.require_enabled()
        if target_user_id == user.id:
            raise BadRequestError("You cannot start a direct conversation with yourself.")
        target = await self.session.get(User, target_user_id)
        if target is None or not target.is_active:
            raise NotFoundError("User not found.")

        direct_key = ":".join(sorted([str(user.id), str(target_user_id)]))
        existing = (
            await self.session.execute(
                select(ChatConversation).where(ChatConversation.direct_key == direct_key)
            )
        ).scalar_one_or_none()
        if existing is not None:
            return (await self._hydrate_conversations([existing], viewer=user))[0]

        conv = ChatConversation(
            kind="direct",
            direct_key=direct_key,
            created_by_id=user.id,
        )
        try:
            async with self.session.begin_nested():
                self.session.add(conv)
                await self.session.flush()
                self.session.add_all(
                    [
                        ChatParticipant(conversation_id=conv.id, user_id=user.id, role="member"),
                        ChatParticipant(
                            conversation_id=conv.id, user_id=target_user_id, role="member"
                        ),
                    ]
                )
                await self.session.flush()
        except IntegrityError:
            conv = (
                await self.session.execute(
                    select(ChatConversation).where(ChatConversation.direct_key == direct_key)
                )
            ).scalar_one()

        return (await self._hydrate_conversations([conv], viewer=user))[0]

    async def create_group(
        self,
        user: User,
        *,
        title: str,
        member_ids: list[uuid.UUID],
    ) -> ChatConversationRead:
        await self.require_enabled()
        clean_title = title.strip()
        if not clean_title:
            raise BadRequestError("Group name cannot be empty.")

        unique_others = list(dict.fromkeys(uid for uid in member_ids if uid != user.id))
        if not unique_others:
            raise BadRequestError("Add at least one other member to create a group.")
        if len(unique_others) > MAX_GROUP_MEMBERS:
            raise BadRequestError(f"Groups support at most {MAX_GROUP_MEMBERS} members.")

        found_users = list(
            (
                await self.session.scalars(
                    select(User).where(User.id.in_(unique_others), User.is_active.is_(True))
                )
            ).all()
        )
        if len(found_users) != len(unique_others):
            raise BadRequestError("One or more selected users were not found or are inactive.")

        now = datetime.now(UTC)
        conv = ChatConversation(
            kind="group",
            title=clean_title,
            created_by_id=user.id,
            last_message_at=now,
        )
        self.session.add(conv)
        await self.session.flush()

        participants = [
            ChatParticipant(
                conversation_id=conv.id,
                user_id=user.id,
                role="owner",
                last_read_at=now,
                seen_at=now,
            ),
            *[
                ChatParticipant(conversation_id=conv.id, user_id=other.id, role="member")
                for other in found_users
            ],
        ]
        self.session.add_all(participants)

        sys_msg = ChatMessage(
            conversation_id=conv.id,
            sender_id=user.id,
            kind="system",
            body="",
            system_event={
                "action": "group_created",
                "actor_name": _display_name(user),
                "title": clean_title,
            },
        )
        self.session.add(sys_msg)
        await self.session.flush()

        conv.last_message_id = sys_msg.id
        conv.last_message_at = sys_msg.created_at
        for p in participants:
            if p.user_id == user.id:
                p.last_read_message_id = sys_msg.id
                p.last_read_at = sys_msg.created_at
                p.seen_at = now
        await self.session.flush()

        result = (await self._hydrate_conversations([conv], viewer=user))[0]
        await self._commit_before_publish()
        all_ids = [user.id, *(u.id for u in found_users)]
        await publish_to_users(
            all_ids,
            "conversation.updated",
            {"conversation_id": str(conv.id)},
        )
        return result

    async def update_group(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        title: str,
    ) -> ChatConversationRead:
        await self.require_enabled()
        conv, participant = await self._get_active_participant(conversation_id, user.id)
        if conv.kind != "group":
            raise BadRequestError("Only group conversations can be renamed.")
        if participant.role not in ("owner", "admin"):
            raise PermissionDeniedError("Only group admins can update group settings.")

        clean_title = title.strip()
        if not clean_title:
            raise BadRequestError("Group name cannot be empty.")

        conv.title = clean_title
        await self._emit_system_event(
            conv,
            actor=user,
            actor_part=participant,
            event={
                "action": "title_changed",
                "actor_name": _display_name(user),
                "title": clean_title,
            },
        )
        return (await self._hydrate_conversations([conv], viewer=user))[0]

    async def upload_group_avatar(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        content_type: str,
        data: bytes,
        storage: ObjectStorage,
    ) -> ChatConversationRead:
        await self.require_enabled()
        conv, participant = await self._get_active_participant(conversation_id, user.id)
        if conv.kind != "group":
            raise BadRequestError("Only group conversations have a group avatar.")
        if participant.role not in ("owner", "admin"):
            raise PermissionDeniedError("Only group admins can update the group avatar.")

        normalized = _normalize_mime(content_type)
        if normalized not in GROUP_AVATAR_EXTENSIONS:
            raise UnsupportedMediaTypeError("Group avatar must be a JPEG, PNG, GIF, or WebP image.")
        if not data:
            raise BadRequestError("The image file is empty.")
        if len(data) > MAX_GROUP_AVATAR_BYTES:
            raise PayloadTooLargeError("Group avatar must be 5 MB or smaller.")
        detected = _detect_image_mime(data)
        if detected is None:
            raise UnsupportedMediaTypeError(
                "Group avatar must be a valid JPEG, PNG, GIF, or WebP image."
            )

        key = f"chat-avatars/{conv.id}/{uuid.uuid4()}.{GROUP_AVATAR_EXTENSIONS[detected]}"
        await storage.put(key, data, content_type=detected)
        old_key = conv.avatar_object_key
        conv.avatar_object_key = key
        conv.avatar_content_type = detected
        conv.avatar_updated_at = datetime.now(UTC)
        await self.session.flush()

        if old_key and old_key != key:
            await storage.delete(old_key)

        member_ids = await self._active_member_ids(conv.id)
        result = (await self._hydrate_conversations([conv], viewer=user))[0]
        await self._commit_before_publish()
        await publish_to_users(
            member_ids,
            "conversation.updated",
            {"conversation_id": str(conv.id)},
        )
        return result

    async def read_group_avatar(
        self,
        user: User,
        conversation_id: uuid.UUID,
        storage: ObjectStorage,
    ) -> tuple[bytes, str] | None:
        await self.require_enabled()
        conv, _ = await self._get_active_participant(conversation_id, user.id)
        if not conv.avatar_object_key:
            return None
        data = await storage.get(conv.avatar_object_key)
        return data, conv.avatar_content_type or "image/png"

    async def add_members(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        user_ids: list[uuid.UUID],
    ) -> ChatConversationRead:
        await self.require_enabled()
        conv, actor_part = await self._get_active_participant(conversation_id, user.id)
        if conv.kind != "group":
            raise BadRequestError("Members can only be added to group conversations.")
        if actor_part.role not in ("owner", "admin"):
            raise PermissionDeniedError("Only group admins can add members.")

        candidate_ids = list(dict.fromkeys(uid for uid in user_ids if uid != user.id))
        if not candidate_ids:
            raise BadRequestError("Select at least one user to add.")

        target_users = {
            u.id: u
            for u in (
                await self.session.scalars(
                    select(User).where(User.id.in_(candidate_ids), User.is_active.is_(True))
                )
            ).all()
        }
        if len(target_users) != len(candidate_ids):
            raise BadRequestError("One or more selected users were not found or are inactive.")

        existing_parts = {
            p.user_id: p
            for p in (
                await self.session.scalars(
                    select(ChatParticipant).where(
                        ChatParticipant.conversation_id == conv.id,
                        ChatParticipant.user_id.in_(candidate_ids),
                    )
                )
            ).all()
        }

        now = datetime.now(UTC)
        added_names: list[str] = []
        for uid in candidate_ids:
            part = existing_parts.get(uid)
            if part is None:
                self.session.add(
                    ChatParticipant(
                        conversation_id=conv.id,
                        user_id=uid,
                        role="member",
                        joined_at=now,
                    )
                )
                added_names.append(_display_name(target_users[uid]))
            elif part.left_at is not None:
                part.left_at = None
                part.role = "member"
                part.joined_at = now
                added_names.append(_display_name(target_users[uid]))

        if not added_names:
            raise BadRequestError("Selected users are already members of this group.")

        active_count = await self.session.scalar(
            select(func.count(ChatParticipant.id)).where(
                ChatParticipant.conversation_id == conv.id,
                ChatParticipant.left_at.is_(None),
            )
        )
        if (active_count or 0) > MAX_GROUP_MEMBERS + 1:
            raise BadRequestError(f"Groups support at most {MAX_GROUP_MEMBERS} members.")

        await self._emit_system_event(
            conv,
            actor=user,
            actor_part=actor_part,
            event={
                "action": "member_added",
                "actor_name": _display_name(user),
                "target_names": added_names,
            },
        )
        return (await self._hydrate_conversations([conv], viewer=user))[0]

    async def remove_or_leave_member(
        self,
        user: User,
        conversation_id: uuid.UUID,
        target_user_id: uuid.UUID,
    ) -> None:
        await self.require_enabled()
        conv, actor_part = await self._get_active_participant(conversation_id, user.id)
        if conv.kind != "group":
            raise BadRequestError("You can only leave or remove members from group chats.")

        is_self = target_user_id == user.id
        target_part = (
            actor_part
            if is_self
            else (
                await self.session.execute(
                    select(ChatParticipant).where(
                        ChatParticipant.conversation_id == conv.id,
                        ChatParticipant.user_id == target_user_id,
                        ChatParticipant.left_at.is_(None),
                    )
                )
            ).scalar_one_or_none()
        )
        if target_part is None:
            raise NotFoundError("Member not found in this group.")

        if not is_self:
            if actor_part.role not in ("owner", "admin"):
                raise PermissionDeniedError("Only group admins can remove members.")
            if actor_part.role == "admin" and target_part.role != "member":
                raise PermissionDeniedError("Admins cannot remove the owner or another admin.")

        now = datetime.now(UTC)
        target_part.left_at = now
        was_owner = target_part.role == "owner"
        target_part.role = "member"

        remaining = list(
            (
                await self.session.scalars(
                    select(ChatParticipant)
                    .where(
                        ChatParticipant.conversation_id == conv.id,
                        ChatParticipant.left_at.is_(None),
                        ChatParticipant.user_id != target_user_id,
                    )
                    .order_by(
                        case((ChatParticipant.role == "admin", 0), else_=1),
                        ChatParticipant.joined_at.asc(),
                    )
                )
            ).all()
        )
        if was_owner and remaining:
            remaining[0].role = "owner"

        target_user = await self.session.get(User, target_user_id)
        target_name = _display_name(target_user) if target_user else "User"

        event: dict[str, Any]
        if is_self:
            event = {"action": "member_left", "actor_name": _display_name(user)}
        else:
            event = {
                "action": "member_removed",
                "actor_name": _display_name(user),
                "target_name": target_name,
            }

        sys_msg = await self._add_system_message(conv, actor=user, event=event)
        await self.session.flush()

        remaining_ids = [p.user_id for p in remaining]
        msg_read = (
            (await self._hydrate_messages([sys_msg], viewer=user))[0] if remaining_ids else None
        )
        await self._commit_before_publish()
        await publish_to_users(
            [target_user_id],
            "conversation.updated",
            {"conversation_id": str(conv.id), "removed": True},
        )
        if remaining_ids and msg_read is not None:
            await publish_to_users(
                remaining_ids,
                "conversation.updated",
                {"conversation_id": str(conv.id)},
            )
            await publish_to_users(
                remaining_ids,
                "message.new",
                {
                    "conversation_id": str(conv.id),
                    "message": msg_read.model_dump(mode="json"),
                },
            )

    async def set_mute(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        muted_until: datetime | None,
    ) -> ChatConversationRead:
        await self.require_enabled()
        conv, participant = await self._get_active_participant(conversation_id, user.id)
        participant.muted_until = _utc(muted_until)
        await self.session.flush()
        result = (await self._hydrate_conversations([conv], viewer=user))[0]
        await self._commit_before_publish()
        await publish_to_users(
            [user.id],
            "conversation.updated",
            {"conversation_id": str(conv.id)},
        )
        return result

    async def update_theme(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        theme_key: str | None,
    ) -> ChatConversationRead:
        await self.require_enabled()
        conv, actor_part = await self._get_active_participant(conversation_id, user.id)
        if conv.theme_key != theme_key:
            conv.theme_key = theme_key
            await self._emit_system_event(
                conv,
                actor=user,
                actor_part=actor_part,
                event={
                    "action": "theme_changed",
                    "actor_name": _display_name(user),
                    "theme_key": theme_key,
                },
                conversation_payload={"theme_key": theme_key},
            )
        return (await self._hydrate_conversations([conv], viewer=user))[0]

    async def set_nickname(
        self,
        user: User,
        conversation_id: uuid.UUID,
        target_user_id: uuid.UUID,
        *,
        nickname: str | None,
    ) -> ChatConversationRead:
        await self.require_enabled()
        conv, actor_part = await self._get_active_participant(conversation_id, user.id)
        target_part = (
            actor_part
            if target_user_id == user.id
            else (
                await self.session.execute(
                    select(ChatParticipant).where(
                        ChatParticipant.conversation_id == conv.id,
                        ChatParticipant.user_id == target_user_id,
                        ChatParticipant.left_at.is_(None),
                    )
                )
            ).scalar_one_or_none()
        )
        if target_part is None:
            raise NotFoundError("Member not found in this conversation.")

        target_user = await self.session.get(User, target_user_id)
        target_name = _display_name(target_user) if target_user else "User"
        if target_part.nickname != nickname:
            target_part.nickname = nickname
            event: dict[str, Any] = (
                {
                    "action": "nickname_changed",
                    "actor_name": _display_name(user),
                    "target_name": target_name,
                    "nickname": nickname,
                }
                if nickname is not None
                else {
                    "action": "nickname_cleared",
                    "actor_name": _display_name(user),
                    "target_name": target_name,
                }
            )
            await self._emit_system_event(
                conv,
                actor=user,
                actor_part=actor_part,
                event=event,
            )
        return (await self._hydrate_conversations([conv], viewer=user))[0]

    async def list_pinned_messages(
        self,
        user: User,
        conversation_id: uuid.UUID,
    ) -> list[ChatPinnedMessageRead]:
        await self.require_enabled()
        await self._get_active_participant(conversation_id, user.id)
        rows = list(
            (
                await self.session.execute(
                    select(ChatPinnedMessage, ChatMessage)
                    .join(ChatMessage, ChatMessage.id == ChatPinnedMessage.message_id)
                    .where(
                        ChatPinnedMessage.conversation_id == conversation_id,
                        ChatMessage.deleted_at.is_(None),
                    )
                    .order_by(ChatPinnedMessage.created_at.desc(), ChatPinnedMessage.id.desc())
                )
            ).all()
        )
        return await self._hydrate_pinned_rows([(p, m) for p, m in rows], viewer=user)

    async def pin_message(
        self,
        user: User,
        message_id: uuid.UUID,
    ) -> ChatPinnedMessageRead:
        await self.require_enabled()
        msg = await self.session.get(ChatMessage, message_id)
        if msg is None:
            raise NotFoundError("Message not found.")
        conv, actor_part = await self._get_active_participant(msg.conversation_id, user.id)
        if msg.kind != "text" or msg.deleted_at is not None:
            raise BadRequestError("This message cannot be pinned.")

        existing = (
            await self.session.execute(
                select(ChatPinnedMessage).where(
                    ChatPinnedMessage.conversation_id == conv.id,
                    ChatPinnedMessage.message_id == msg.id,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            return (await self._hydrate_pinned_rows([(existing, msg)], viewer=user))[0]

        pin_count = int(
            await self.session.scalar(
                select(func.count(ChatPinnedMessage.id))
                .join(ChatMessage, ChatMessage.id == ChatPinnedMessage.message_id)
                .where(
                    ChatPinnedMessage.conversation_id == conv.id,
                    ChatMessage.deleted_at.is_(None),
                )
            )
            or 0
        )
        if pin_count >= MAX_PINS_PER_CONVERSATION:
            raise BadRequestError(
                f"A conversation can have at most {MAX_PINS_PER_CONVERSATION} pinned messages."
            )

        pin = ChatPinnedMessage(
            conversation_id=conv.id,
            message_id=msg.id,
            pinned_by_id=user.id,
        )
        self.session.add(pin)
        await self.session.flush()

        await self._emit_system_event(
            conv,
            actor=user,
            actor_part=actor_part,
            event={
                "action": "message_pinned",
                "actor_name": _display_name(user),
                "message_id": str(msg.id),
                "excerpt": _excerpt_of(msg.body, 80),
            },
        )
        member_ids = await self._active_member_ids(conv.id)
        await publish_to_users(
            member_ids,
            "pin.updated",
            {
                "conversation_id": str(conv.id),
                "message_id": str(msg.id),
                "is_pinned": True,
            },
        )
        return (await self._hydrate_pinned_rows([(pin, msg)], viewer=user))[0]

    async def unpin_message(
        self,
        user: User,
        message_id: uuid.UUID,
    ) -> None:
        await self.require_enabled()
        msg = await self.session.get(ChatMessage, message_id)
        if msg is None:
            raise NotFoundError("Message not found.")
        conv, actor_part = await self._get_active_participant(msg.conversation_id, user.id)
        pin = (
            await self.session.execute(
                select(ChatPinnedMessage).where(
                    ChatPinnedMessage.conversation_id == conv.id,
                    ChatPinnedMessage.message_id == msg.id,
                )
            )
        ).scalar_one_or_none()
        if pin is None:
            raise NotFoundError("Pinned message not found.")

        await self.session.delete(pin)
        await self.session.flush()
        await self._emit_system_event(
            conv,
            actor=user,
            actor_part=actor_part,
            event={
                "action": "message_unpinned",
                "actor_name": _display_name(user),
                "message_id": str(msg.id),
            },
        )
        member_ids = await self._active_member_ids(conv.id)
        await publish_to_users(
            member_ids,
            "pin.updated",
            {
                "conversation_id": str(conv.id),
                "message_id": str(msg.id),
                "is_pinned": False,
            },
        )

    # ------------------------------------------------------------------
    # Messages, Reactions, Read Receipts & Typing
    # ------------------------------------------------------------------

    async def list_messages(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        before_id: uuid.UUID | None = None,
        after_id: uuid.UUID | None = None,
        around_id: uuid.UUID | None = None,
        limit: int = 40,
    ) -> ChatMessagePage:
        await self.require_enabled()
        conv, _ = await self._get_active_participant(conversation_id, user.id)

        if around_id is not None:
            anchor = await self._get_message_in_conv(conv.id, around_id)
            half = max(1, limit // 2)
            older = list(
                (
                    await self.session.scalars(
                        select(ChatMessage)
                        .where(
                            ChatMessage.conversation_id == conv.id,
                            tuple_(ChatMessage.created_at, ChatMessage.id)
                            < (anchor.created_at, anchor.id),
                        )
                        .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
                        .limit(half + 1)
                    )
                ).all()
            )
            has_more_before = len(older) > half
            older_rows = list(reversed(older[:half]))

            newer = list(
                (
                    await self.session.scalars(
                        select(ChatMessage)
                        .where(
                            ChatMessage.conversation_id == conv.id,
                            tuple_(ChatMessage.created_at, ChatMessage.id)
                            > (anchor.created_at, anchor.id),
                        )
                        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
                        .limit(half + 1)
                    )
                ).all()
            )
            has_more_after = len(newer) > half
            rows = [*older_rows, anchor, *newer[:half]]
            return ChatMessagePage(
                items=await self._hydrate_messages(rows, viewer=user),
                has_more_before=has_more_before,
                has_more_after=has_more_after,
            )

        if after_id is not None:
            anchor = await self._get_message_in_conv(conv.id, after_id)
            fetched = list(
                (
                    await self.session.scalars(
                        select(ChatMessage)
                        .where(
                            ChatMessage.conversation_id == conv.id,
                            tuple_(ChatMessage.created_at, ChatMessage.id)
                            > (anchor.created_at, anchor.id),
                        )
                        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
                        .limit(limit + 1)
                    )
                ).all()
            )
            has_more_after = len(fetched) > limit
            rows = fetched[:limit]
            return ChatMessagePage(
                items=await self._hydrate_messages(rows, viewer=user),
                has_more_before=True,
                has_more_after=has_more_after,
            )

        stmt = select(ChatMessage).where(ChatMessage.conversation_id == conv.id)
        has_more_after = False
        if before_id is not None:
            anchor = await self._get_message_in_conv(conv.id, before_id)
            stmt = stmt.where(
                tuple_(ChatMessage.created_at, ChatMessage.id) < (anchor.created_at, anchor.id)
            )
            has_more_after = True

        fetched = list(
            (
                await self.session.scalars(
                    stmt.order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc()).limit(
                        limit + 1
                    )
                )
            ).all()
        )
        has_more_before = len(fetched) > limit
        rows = list(reversed(fetched[:limit]))
        return ChatMessagePage(
            items=await self._hydrate_messages(rows, viewer=user),
            has_more_before=has_more_before,
            has_more_after=has_more_after,
        )

    async def send_message(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        body: str = "",
        reply_to_id: uuid.UUID | None = None,
        shared_page_id: uuid.UUID | None = None,
        nas_share_grant_id: uuid.UUID | None = None,
        files: list[UploadedChatFile] | None = None,
        storage: ObjectStorage | None = None,
    ) -> ChatMessageRead:
        await self.require_enabled()
        conv, participant = await self._get_active_participant(conversation_id, user.id)

        clean_body = body.strip()
        if len(clean_body) > MAX_MESSAGE_LENGTH:
            raise BadRequestError(f"Messages cannot exceed {MAX_MESSAGE_LENGTH} characters.")

        upload_list = files or []
        if len(upload_list) > MAX_ATTACHMENTS_PER_MESSAGE:
            raise BadRequestError(
                f"You can attach at most {MAX_ATTACHMENTS_PER_MESSAGE} files per message."
            )

        if (
            not clean_body
            and not upload_list
            and shared_page_id is None
            and nas_share_grant_id is None
        ):
            raise BadRequestError("Message cannot be empty.")

        if nas_share_grant_id is not None:
            await self._require_own_nas_grant(user, nas_share_grant_id)

        if reply_to_id is not None:
            await self._get_message_in_conv(conv.id, reply_to_id)

        if shared_page_id is not None:
            page = await self.session.get(WikiPage, shared_page_id)
            if page is None or not await PermissionService(self.session).can_view_page(page, user):
                raise NotFoundError("Shared page not found.")

        effective = await SiteSettingsService(self.session).get_effective()
        max_bytes = min(MAX_CHAT_ATTACHMENT_BYTES, effective.max_upload_size_bytes)
        max_mb = min(MAX_CHAT_ATTACHMENT_MB, effective.max_upload_size_mb)
        prepared: list[tuple[ChatAttachment, bytes]] = []
        if upload_list:
            for item in upload_list:
                safe_name = safe_attachment_filename(item.filename)
                normalized_type = _normalize_mime(item.content_type)
                reject_svg(safe_name, normalized_type)
                if (
                    Path(safe_name).suffix.lower() in _BLOCKED_CHAT_EXTENSIONS
                    or normalized_type in _BLOCKED_CHAT_MIME_TYPES
                ):
                    raise UnsupportedMediaTypeError(
                        "Executable or active web files cannot be uploaded in chat."
                    )
                if not attachment_extension_allowed(safe_name, effective.allowed_attachment_types):
                    raise UnsupportedMediaTypeError(
                        "This file type is not allowed by workspace settings."
                    )
                if not item.data:
                    raise BadRequestError("Attached file is empty.")
                if len(item.data) > max_bytes:
                    raise PayloadTooLargeError(f"Attachments must be {max_mb} MB or smaller.")
                detected_img = _detect_image_mime(item.data)
                is_image = detected_img is not None and normalized_type in IMAGE_MIME_TYPES
                stored_mime = (
                    detected_img if is_image and detected_img is not None else normalized_type
                )
                att_id = uuid.uuid4()
                key = f"chat-attachments/{conv.id}/{att_id}/{safe_storage_filename(safe_name)}"
                prepared.append(
                    (
                        ChatAttachment(
                            id=att_id,
                            conversation_id=conv.id,
                            filename=safe_name,
                            content_type=stored_mime,
                            object_key=key,
                            size_bytes=len(item.data),
                            is_image=is_image,
                        ),
                        item.data,
                    )
                )

        initial_preview: dict[str, Any] | None = None
        if shared_page_id is None and nas_share_grant_id is None:
            first_url = extract_first_url(clean_body)
            if first_url is not None:
                initial_preview = get_cached_link_preview(first_url)

        msg = ChatMessage(
            conversation_id=conv.id,
            sender_id=user.id,
            kind="text",
            body=clean_body,
            reply_to_id=reply_to_id,
            shared_page_id=shared_page_id,
            nas_share_grant_id=nas_share_grant_id,
            link_preview=initial_preview,
        )
        self.session.add(msg)
        await self.session.flush()

        for att, _data in prepared:
            att.message_id = msg.id
            self.session.add(att)
        if prepared:
            await self.session.flush()

        if prepared and storage is not None:
            stored_keys: list[str] = []
            try:
                for att, raw in prepared:
                    await storage.put(att.object_key, raw, content_type=att.content_type)
                    stored_keys.append(att.object_key)
            except ServiceUnavailableError:
                for key in stored_keys:
                    await storage.delete(key)
                raise

        conv.last_message_id = msg.id
        conv.last_message_at = msg.created_at
        participant.last_read_message_id = msg.id
        participant.last_read_at = msg.created_at
        participant.seen_at = datetime.now(UTC)
        members = await self._active_member_users(conv.id)
        await self._notify_mentions(conv, user, clean_body, members)
        await self.session.flush()

        sender_view = (await self._hydrate_messages([msg], viewer=user))[0]
        await self._broadcast_message_event("message.new", msg, sender_view, members, actor=user)
        return sender_view

    async def _require_own_nas_grant(self, user: User, grant_id: uuid.UUID) -> None:
        from app.modules.nas.chat import require_own_grant

        await require_own_grant(self.session, user, grant_id)

    async def _forwardable_nas_grant(self, user: User, grant_id: uuid.UUID) -> Any:
        from app.modules.nas.chat import forwardable_grant

        return await forwardable_grant(self.session, user, grant_id)

    async def _copy_nas_grant(
        self, user: User, source: Any, conversation_id: uuid.UUID
    ) -> uuid.UUID:
        from app.modules.nas.chat import copy_grant_to_conversation

        return await copy_grant_to_conversation(self.session, user, source, conversation_id)

    async def _withdraw_nas_grant(self, user: User, msg: ChatMessage) -> None:
        from app.modules.nas.chat import withdraw_message_grant

        await withdraw_message_grant(self.session, user, msg)

    async def forward_message(
        self,
        user: User,
        message_id: uuid.UUID,
        *,
        conversation_ids: list[uuid.UUID],
        user_ids: list[uuid.UUID],
        storage: ObjectStorage,
    ) -> list[ChatMessageRead]:
        await self.require_enabled()
        src = await self.session.get(ChatMessage, message_id)
        if src is None:
            raise NotFoundError("Message not found.")
        await self._get_active_participant(src.conversation_id, user.id)
        if src.kind != "text" or src.deleted_at is not None:
            raise BadRequestError("This message cannot be forwarded.")

        target_pairs: list[tuple[ChatConversation, ChatParticipant]] = []
        seen_conv_ids: set[uuid.UUID] = set()
        for cid in conversation_ids:
            if cid in seen_conv_ids:
                continue
            conv, part = await self._get_active_participant(cid, user.id)
            seen_conv_ids.add(conv.id)
            target_pairs.append((conv, part))
        for uid in dict.fromkeys(user_ids):
            conv_read = await self.get_or_create_direct(user, uid)
            if conv_read.id in seen_conv_ids:
                continue
            conv, part = await self._get_active_participant(conv_read.id, user.id)
            seen_conv_ids.add(conv.id)
            target_pairs.append((conv, part))

        if not target_pairs:
            raise BadRequestError("Select at least one recipient to forward to.")
        if len(target_pairs) > MAX_FORWARD_TARGETS:
            raise BadRequestError(
                f"You can forward to at most {MAX_FORWARD_TARGETS} recipients at once."
            )

        forwarded_shared_page_id: uuid.UUID | None = None
        if src.shared_page_id is not None:
            page = await self.session.get(WikiPage, src.shared_page_id)
            if page is not None and await PermissionService(self.session).can_view_page(page, user):
                forwarded_shared_page_id = src.shared_page_id

        nas_source = None
        if src.nas_share_grant_id is not None:
            nas_source = await self._forwardable_nas_grant(user, src.nas_share_grant_id)

        src_attachments = list(
            (
                await self.session.scalars(
                    select(ChatAttachment)
                    .where(ChatAttachment.message_id == src.id)
                    .order_by(ChatAttachment.created_at.asc(), ChatAttachment.id.asc())
                )
            ).all()
        )
        src_blobs: list[tuple[ChatAttachment, bytes]] = []
        for att in src_attachments:
            src_blobs.append((att, await storage.get(att.object_key)))

        now = datetime.now(UTC)
        created_msgs: list[ChatMessage] = []
        stored_keys: list[str] = []
        try:
            for target_conv, actor_part in target_pairs:
                new_msg = ChatMessage(
                    conversation_id=target_conv.id,
                    sender_id=user.id,
                    kind="text",
                    body=src.body,
                    shared_page_id=forwarded_shared_page_id,
                    link_preview=dict(src.link_preview) if src.link_preview else None,
                    is_forwarded=True,
                    forwarded_from_message_id=src.id,
                )
                if nas_source is not None:
                    new_msg.nas_share_grant_id = await self._copy_nas_grant(
                        user, nas_source, target_conv.id
                    )
                self.session.add(new_msg)
                await self.session.flush()

                for att, raw_bytes in src_blobs:
                    att_id = uuid.uuid4()
                    new_key = (
                        f"chat-attachments/{target_conv.id}/{att_id}/"
                        f"{safe_storage_filename(att.filename)}"
                    )
                    await storage.put(new_key, raw_bytes, content_type=att.content_type)
                    stored_keys.append(new_key)
                    self.session.add(
                        ChatAttachment(
                            id=att_id,
                            message_id=new_msg.id,
                            conversation_id=target_conv.id,
                            filename=att.filename,
                            content_type=att.content_type,
                            object_key=new_key,
                            size_bytes=len(raw_bytes),
                            is_image=att.is_image,
                        )
                    )

                target_conv.last_message_id = new_msg.id
                target_conv.last_message_at = new_msg.created_at
                actor_part.last_read_message_id = new_msg.id
                actor_part.last_read_at = new_msg.created_at
                actor_part.seen_at = now
                created_msgs.append(new_msg)
            await self.session.flush()
        except ServiceUnavailableError:
            for key in stored_keys:
                await storage.delete(key)
            raise

        results: list[ChatMessageRead] = []
        for new_msg, (target_conv, _part) in zip(created_msgs, target_pairs, strict=True):
            members = await self._active_member_users(target_conv.id)
            if new_msg.body:
                await self._notify_mentions(target_conv, user, new_msg.body, members)
            sender_view = (await self._hydrate_messages([new_msg], viewer=user))[0]
            results.append(sender_view)
            await self._broadcast_message_event(
                "message.new", new_msg, sender_view, members, actor=user
            )
        return results

    async def edit_message(
        self,
        user: User,
        message_id: uuid.UUID,
        *,
        body: str,
    ) -> ChatMessageRead:
        await self.require_enabled()
        msg = await self.session.get(ChatMessage, message_id)
        if msg is None:
            raise NotFoundError("Message not found.")
        conv, _ = await self._get_active_participant(msg.conversation_id, user.id)
        if msg.sender_id != user.id:
            raise PermissionDeniedError("You can only edit your own messages.")
        if msg.kind != "text" or msg.deleted_at is not None:
            raise BadRequestError("This message cannot be edited.")

        clean_body = body.strip()
        if not clean_body:
            raise BadRequestError("Message cannot be empty.")
        if len(clean_body) > MAX_MESSAGE_LENGTH:
            raise BadRequestError(f"Messages cannot exceed {MAX_MESSAGE_LENGTH} characters.")

        previous_body = msg.body
        poll_id = (
            await self.session.execute(
                select(ChatPoll.id).where(ChatPoll.message_id == msg.id)
            )
        ).scalar_one_or_none()
        if poll_id is not None:
            raise BadRequestError("Polls cannot be edited.")

        msg.body = clean_body
        msg.edited_at = datetime.now(UTC)
        if msg.shared_page_id is None:
            first_url = extract_first_url(clean_body)
            prev_url = msg.link_preview.get("url") if isinstance(msg.link_preview, dict) else None
            if first_url is None:
                msg.link_preview = None
            elif first_url != prev_url:
                msg.link_preview = get_cached_link_preview(first_url)
        members = await self._active_member_users(msg.conversation_id)
        await self._notify_mentions(
            conv,
            user,
            clean_body,
            members,
            previous_body=previous_body,
        )
        await self.session.flush()

        sender_view = (await self._hydrate_messages([msg], viewer=user))[0]
        await self._broadcast_message_event(
            "message.updated", msg, sender_view, members, actor=user
        )
        return sender_view

    async def unsend_message(
        self,
        user: User,
        message_id: uuid.UUID,
        *,
        storage: ObjectStorage,
    ) -> ChatMessageRead:
        await self.require_enabled()
        msg = await self.session.get(ChatMessage, message_id)
        if msg is None:
            raise NotFoundError("Message not found.")
        await self._get_active_participant(msg.conversation_id, user.id)
        if msg.sender_id != user.id:
            raise PermissionDeniedError("You can only unsend your own messages.")
        if msg.kind != "text" or msg.deleted_at is not None:
            raise BadRequestError("This message cannot be unsent.")

        attachments = list(
            (
                await self.session.scalars(
                    select(ChatAttachment).where(ChatAttachment.message_id == msg.id)
                )
            ).all()
        )
        reactions = list(
            (
                await self.session.scalars(
                    select(ChatReaction).where(ChatReaction.message_id == msg.id)
                )
            ).all()
        )
        pins = list(
            (
                await self.session.scalars(
                    select(ChatPinnedMessage).where(ChatPinnedMessage.message_id == msg.id)
                )
            ).all()
        )
        for att in attachments:
            await self.session.delete(att)
        for react in reactions:
            await self.session.delete(react)
        for pin in pins:
            await self.session.delete(pin)

        msg.deleted_at = datetime.now(UTC)
        msg.body = ""
        msg.shared_page_id = None
        if msg.nas_share_grant_id is not None:
            await self._withdraw_nas_grant(user, msg)
        msg.nas_share_grant_id = None
        msg.link_preview = None
        await self.session.flush()

        for att in attachments:
            await storage.delete(att.object_key)

        msg_read = (await self._hydrate_messages([msg], viewer=user))[0]
        member_ids = await self._active_member_ids(msg.conversation_id)
        await self._commit_before_publish()
        await publish_to_users(
            member_ids,
            "message.deleted",
            {
                "conversation_id": str(msg.conversation_id),
                "message": msg_read.model_dump(mode="json"),
            },
        )
        if pins:
            await publish_to_users(
                member_ids,
                "pin.updated",
                {
                    "conversation_id": str(msg.conversation_id),
                    "message_id": str(msg.id),
                    "is_pinned": False,
                },
            )
            await publish_to_users(
                member_ids,
                "conversation.updated",
                {"conversation_id": str(msg.conversation_id)},
            )
        return msg_read

    async def toggle_reaction(
        self,
        user: User,
        message_id: uuid.UUID,
        *,
        emoji: str,
    ) -> list[ChatReactionSummary]:
        await self.require_enabled()
        msg = await self.session.get(ChatMessage, message_id)
        if msg is None:
            raise NotFoundError("Message not found.")
        await self._get_active_participant(msg.conversation_id, user.id)
        if msg.kind != "text" or msg.deleted_at is not None:
            raise BadRequestError("You cannot react to this message.")

        existing = (
            await self.session.execute(
                select(ChatReaction).where(
                    ChatReaction.message_id == msg.id,
                    ChatReaction.user_id == user.id,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            if existing.emoji == emoji:
                await self.session.delete(existing)
            else:
                existing.emoji = emoji
        else:
            self.session.add(ChatReaction(message_id=msg.id, user_id=user.id, emoji=emoji))
        await self.session.flush()

        members = await self._active_member_users(msg.conversation_id)
        summaries_by_viewer: dict[uuid.UUID, list[ChatReactionSummary]] = {}
        reactions = list(
            (
                await self.session.scalars(
                    select(ChatReaction)
                    .where(ChatReaction.message_id == msg.id)
                    .order_by(ChatReaction.created_at.asc())
                )
            ).all()
        )
        reactor_ids = [r.user_id for r in reactions]
        reactors: dict[uuid.UUID, User] = {}
        if reactor_ids:
            reactors = {
                u.id: u
                for u in (
                    await self.session.scalars(select(User).where(User.id.in_(reactor_ids)))
                ).all()
            }

        summaries_to_publish = [
            (member.id, self._group_reactions(reactions, reactors, viewer_id=member.id))
            for member in members
        ]
        for member_id, summaries in summaries_to_publish:
            summaries_by_viewer[member_id] = summaries
        await self._commit_before_publish()
        for member_id, summaries in summaries_to_publish:
            await publish_to_users(
                [member_id],
                "reaction.updated",
                {
                    "conversation_id": str(msg.conversation_id),
                    "message_id": str(msg.id),
                    "reactions": [s.model_dump(mode="json") for s in summaries],
                },
            )
        return summaries_by_viewer[user.id]

    async def mark_read(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        message_id: uuid.UUID | None = None,
    ) -> None:
        await self.require_enabled()
        conv, participant = await self._get_active_participant(conversation_id, user.id)

        target_id = message_id or conv.last_message_id
        if target_id is None:
            return
        target = await self._get_message_in_conv(conv.id, target_id)

        current_read_at = _utc(participant.last_read_at)
        target_created_at = _utc(target.created_at)
        if (
            current_read_at is not None
            and target_created_at is not None
            and target_created_at < current_read_at
        ):
            return

        if participant.last_read_message_id == target.id:
            return

        now = datetime.now(UTC)
        participant.last_read_message_id = target.id
        participant.last_read_at = target.created_at
        participant.seen_at = now
        await self.session.flush()

        member_ids = await self._active_member_ids(conv.id)
        await self._commit_before_publish()
        await publish_to_users(
            member_ids,
            "read_receipt",
            {
                "conversation_id": str(conv.id),
                "user_id": str(user.id),
                "last_read_message_id": str(target.id),
                "last_read_at": target.created_at.isoformat(),
                "seen_at": now.isoformat(),
            },
        )

    async def send_typing(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        is_typing: bool,
    ) -> None:
        await self.require_enabled()
        await self._get_active_participant(conversation_id, user.id)
        member_ids = [
            uid for uid in await self._active_member_ids(conversation_id) if uid != user.id
        ]
        if not member_ids:
            return
        await publish_to_users(
            member_ids,
            "typing",
            {
                "conversation_id": str(conversation_id),
                "user_id": str(user.id),
                "username": user.username,
                "full_name": _display_name(user),
                "is_typing": is_typing,
            },
        )

    async def list_media(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        kind: MediaKind = "images",
        limit: int = 40,
        offset: int = 0,
    ) -> list[ChatAttachmentRead]:
        await self.require_enabled()
        await self._get_active_participant(conversation_id, user.id)
        rows = list(
            (
                await self.session.scalars(
                    select(ChatAttachment)
                    .where(
                        ChatAttachment.conversation_id == conversation_id,
                        ChatAttachment.is_image.is_(kind == "images"),
                    )
                    .order_by(ChatAttachment.created_at.desc())
                    .limit(limit)
                    .offset(offset)
                )
            ).all()
        )
        return [self._attachment_read(att) for att in rows]

    async def list_links(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        limit: int = 40,
        offset: int = 0,
    ) -> list[ChatSharedLinkRead]:
        await self.require_enabled()
        await self._get_active_participant(conversation_id, user.id)
        rows = list(
            (
                await self.session.scalars(
                    select(ChatMessage)
                    .where(
                        ChatMessage.conversation_id == conversation_id,
                        ChatMessage.kind == "text",
                        ChatMessage.deleted_at.is_(None),
                        or_(
                            ChatMessage.link_preview.is_not(None),
                            ChatMessage.body.ilike("%http://%"),
                            ChatMessage.body.ilike("%https://%"),
                        ),
                    )
                    .order_by(ChatMessage.created_at.desc())
                    .limit(limit + offset + 20)
                )
            ).all()
        )
        sender_ids = {msg.sender_id for msg in rows if msg.sender_id is not None}
        users_by_id: dict[uuid.UUID, User] = {}
        presence_map: dict[uuid.UUID, tuple[bool, datetime | None]] = {}
        if sender_ids:
            users_by_id = {
                u.id: u
                for u in (
                    await self.session.scalars(select(User).where(User.id.in_(sender_ids)))
                ).all()
            }
            presence_map = await resolve_presence(self.session, sender_ids)

        items: list[ChatSharedLinkRead] = []
        for msg in rows:
            sender_obj = users_by_id.get(msg.sender_id) if msg.sender_id else None
            sender_read = (
                _build_user_read(sender_obj, presence_map) if sender_obj is not None else None
            )
            preview = msg.link_preview if isinstance(msg.link_preview, dict) else None
            urls = extract_all_urls(msg.body)
            if preview is not None:
                preview_url = preview.get("url")
                if isinstance(preview_url, str) and preview_url and preview_url not in urls:
                    urls = [preview_url, *urls]
            for idx, url in enumerate(urls):
                matched = preview is not None and (preview.get("url") == url or idx == 0)
                items.append(
                    ChatSharedLinkRead(
                        message_id=msg.id,
                        url=url,
                        title=preview.get("title") if matched and preview else None,
                        description=preview.get("description") if matched and preview else None,
                        image_url=preview.get("image_url") if matched and preview else None,
                        site_name=preview.get("site_name") if matched and preview else None,
                        favicon_url=preview.get("favicon_url") if matched and preview else None,
                        sender=sender_read,
                        created_at=msg.created_at,
                    )
                )
        return items[offset : offset + limit]

    async def read_attachment(
        self,
        user: User,
        attachment_id: uuid.UUID,
        *,
        storage: ObjectStorage,
    ) -> tuple[ChatAttachment, bytes]:
        await self.require_enabled()
        att = await self.session.get(ChatAttachment, attachment_id)
        if att is None:
            raise NotFoundError("Attachment not found.")
        await self._get_active_participant(att.conversation_id, user.id)
        data = await storage.get(att.object_key)
        return att, data

    async def search_messages(
        self,
        user: User,
        *,
        q: str,
        conversation_id: uuid.UUID | None = None,
        limit: int = 25,
    ) -> list[ChatSearchHitRead]:
        await self.require_enabled()
        term = q.strip()
        if not term:
            return []

        if conversation_id is not None:
            await self._get_active_participant(conversation_id, user.id)
            target_conv_ids = [conversation_id]
        else:
            target_conv_ids = list(
                (
                    await self.session.scalars(
                        select(ChatParticipant.conversation_id).where(
                            ChatParticipant.user_id == user.id,
                            ChatParticipant.left_at.is_(None),
                        )
                    )
                ).all()
            )
            if not target_conv_ids:
                return []

        like = f"%{_escape_like(term)}%"
        rows = list(
            (
                await self.session.scalars(
                    select(ChatMessage)
                    .where(
                        ChatMessage.conversation_id.in_(target_conv_ids),
                        ChatMessage.kind == "text",
                        ChatMessage.deleted_at.is_(None),
                        ChatMessage.body.ilike(like, escape="\\"),
                    )
                    .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
                    .limit(limit)
                )
            ).all()
        )
        if not rows:
            return []

        hydrated = await self._hydrate_messages(rows, viewer=user)
        hit_conv_ids = list({m.conversation_id for m in rows})
        convs = list(
            (
                await self.session.scalars(
                    select(ChatConversation).where(ChatConversation.id.in_(hit_conv_ids))
                )
            ).all()
        )
        conv_reads = {c.id: c for c in await self._hydrate_conversations(convs, viewer=user)}

        hits: list[ChatSearchHitRead] = []
        for msg_read in hydrated:
            conv_read = conv_reads[msg_read.conversation_id]
            title = conv_read.title
            if not title:
                others = [p for p in conv_read.participants if p.user.id != user.id]
                title = (
                    _display_name_from_read(others[0].user)
                    if others
                    else conv_read.participants[0].user.username
                )
            hits.append(ChatSearchHitRead(message=msg_read, conversation_title=title))
        return hits

    # ------------------------------------------------------------------
    # Polls
    # ------------------------------------------------------------------

    async def create_poll(
        self,
        user: User,
        conversation_id: uuid.UUID,
        *,
        question: str,
        options: list[str],
        allow_multiple: bool = True,
        allow_add_options: bool = True,
    ) -> ChatMessageRead:
        await self.require_enabled()
        conv, participant = await self._get_active_participant(conversation_id, user.id)

        clean_question = question.strip()
        if not clean_question:
            raise BadRequestError("Poll question cannot be empty.")
        if len(clean_question) > MAX_POLL_QUESTION_LENGTH:
            raise BadRequestError(
                f"Poll question cannot exceed {MAX_POLL_QUESTION_LENGTH} characters."
            )

        clean_options: list[str] = []
        seen: set[str] = set()
        for raw in options:
            opt = raw.strip()
            if not opt:
                continue
            if len(opt) > MAX_POLL_OPTION_LENGTH:
                raise BadRequestError(
                    f"Poll options cannot exceed {MAX_POLL_OPTION_LENGTH} characters."
                )
            lowered = opt.lower()
            if lowered in seen:
                continue
            seen.add(lowered)
            clean_options.append(opt)
        if len(clean_options) < MIN_POLL_OPTIONS:
            raise BadRequestError(
                f"Provide at least {MIN_POLL_OPTIONS} distinct non-empty options."
            )

        msg = ChatMessage(
            conversation_id=conv.id,
            sender_id=user.id,
            kind="text",
            body=clean_question,
        )
        self.session.add(msg)
        await self.session.flush()

        poll = ChatPoll(
            message_id=msg.id,
            conversation_id=conv.id,
            question=clean_question,
            allow_multiple=allow_multiple,
            allow_add_options=allow_add_options,
        )
        self.session.add(poll)
        await self.session.flush()

        self.session.add_all(
            [
                ChatPollOption(
                    poll_id=poll.id,
                    text=opt_text,
                    position=idx,
                    created_by_id=user.id,
                )
                for idx, opt_text in enumerate(clean_options)
            ]
        )

        now = datetime.now(UTC)
        conv.last_message_id = msg.id
        conv.last_message_at = msg.created_at
        participant.last_read_message_id = msg.id
        participant.last_read_at = msg.created_at
        participant.seen_at = now
        await self.session.flush()

        members = await self._active_member_users(conv.id)
        sender_view = (await self._hydrate_messages([msg], viewer=user))[0]
        await self._broadcast_message_event("message.new", msg, sender_view, members, actor=user)
        return sender_view

    async def _get_poll_and_message(self, poll_id: uuid.UUID) -> tuple[ChatPoll, ChatMessage]:
        poll = await self.session.get(ChatPoll, poll_id)
        if poll is None:
            raise NotFoundError("Poll not found.")
        msg = await self.session.get(ChatMessage, poll.message_id)
        if msg is None or msg.deleted_at is not None:
            raise NotFoundError("Poll not found.")
        return poll, msg

    async def _finish_poll_mutation(
        self,
        poll: ChatPoll,
        msg: ChatMessage,
        *,
        viewer: User,
    ) -> ChatMessageRead:
        members = await self._active_member_users(poll.conversation_id)
        sender_view = (await self._hydrate_messages([msg], viewer=viewer))[0]
        await self._broadcast_message_event(
            "message.updated", msg, sender_view, members, actor=viewer
        )
        return sender_view

    async def toggle_poll_vote(
        self,
        user: User,
        poll_id: uuid.UUID,
        *,
        option_id: uuid.UUID,
    ) -> ChatMessageRead:
        await self.require_enabled()
        poll, msg = await self._get_poll_and_message(poll_id)
        await self._get_active_participant(poll.conversation_id, user.id)
        if poll.is_closed:
            raise BadRequestError("This poll has been closed.")

        opt = await self.session.get(ChatPollOption, option_id)
        if opt is None or opt.poll_id != poll.id:
            raise NotFoundError("Poll option not found.")

        existing = (
            await self.session.execute(
                select(ChatPollVote).where(
                    ChatPollVote.option_id == opt.id,
                    ChatPollVote.user_id == user.id,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            await self.session.delete(existing)
        else:
            if not poll.allow_multiple:
                await self.session.execute(
                    delete(ChatPollVote).where(
                        ChatPollVote.poll_id == poll.id,
                        ChatPollVote.user_id == user.id,
                    )
                )
            self.session.add(ChatPollVote(poll_id=poll.id, option_id=opt.id, user_id=user.id))
        await self.session.flush()
        return await self._finish_poll_mutation(poll, msg, viewer=user)

    async def add_poll_option(
        self,
        user: User,
        poll_id: uuid.UUID,
        *,
        text: str,
    ) -> ChatMessageRead:
        await self.require_enabled()
        poll, msg = await self._get_poll_and_message(poll_id)
        await self._get_active_participant(poll.conversation_id, user.id)
        if poll.is_closed:
            raise BadRequestError("This poll has been closed.")
        if not poll.allow_add_options:
            raise PermissionDeniedError("Adding options is disabled for this poll.")

        clean_text = text.strip()
        if not clean_text:
            raise BadRequestError("Option text cannot be empty.")
        if len(clean_text) > MAX_POLL_OPTION_LENGTH:
            raise BadRequestError(
                f"Poll options cannot exceed {MAX_POLL_OPTION_LENGTH} characters."
            )

        existing_opts = list(
            (
                await self.session.scalars(
                    select(ChatPollOption).where(ChatPollOption.poll_id == poll.id)
                )
            ).all()
        )
        if len(existing_opts) >= MAX_POLL_OPTIONS:
            raise BadRequestError(f"Polls can have at most {MAX_POLL_OPTIONS} options.")
        if any(o.text.strip().lower() == clean_text.lower() for o in existing_opts):
            raise BadRequestError("That option already exists.")

        next_pos = max((o.position for o in existing_opts), default=-1) + 1
        new_opt = ChatPollOption(
            poll_id=poll.id,
            text=clean_text,
            position=next_pos,
            created_by_id=user.id,
        )
        self.session.add(new_opt)
        await self.session.flush()

        if not poll.allow_multiple:
            await self.session.execute(
                delete(ChatPollVote).where(
                    ChatPollVote.poll_id == poll.id,
                    ChatPollVote.user_id == user.id,
                )
            )
        self.session.add(ChatPollVote(poll_id=poll.id, option_id=new_opt.id, user_id=user.id))
        await self.session.flush()
        return await self._finish_poll_mutation(poll, msg, viewer=user)

    async def close_poll(
        self,
        user: User,
        poll_id: uuid.UUID,
    ) -> ChatMessageRead:
        await self.require_enabled()
        poll, msg = await self._get_poll_and_message(poll_id)
        conv, participant = await self._get_active_participant(poll.conversation_id, user.id)
        is_admin = conv.kind == "group" and participant.role in ("owner", "admin")
        if msg.sender_id != user.id and not is_admin:
            raise PermissionDeniedError(
                "Only the poll creator or a group admin can close this poll."
            )

        if not poll.is_closed:
            poll.is_closed = True
            poll.closed_at = datetime.now(UTC)
            await self.session.flush()

        return await self._finish_poll_mutation(poll, msg, viewer=user)

    # ------------------------------------------------------------------
    # Internal Hydration Helpers
    # ------------------------------------------------------------------

    async def _get_message_in_conv(
        self, conversation_id: uuid.UUID, message_id: uuid.UUID
    ) -> ChatMessage:
        msg = await self.session.get(ChatMessage, message_id)
        if msg is None or msg.conversation_id != conversation_id:
            raise NotFoundError("Message not found.")
        return msg

    async def _add_system_message(
        self,
        conv: ChatConversation,
        *,
        actor: User,
        event: dict[str, Any],
    ) -> ChatMessage:
        msg = ChatMessage(
            conversation_id=conv.id,
            sender_id=actor.id,
            kind="system",
            body="",
            system_event=event,
        )
        self.session.add(msg)
        await self.session.flush()
        conv.last_message_id = msg.id
        conv.last_message_at = msg.created_at
        return msg

    async def _commit_before_publish(self) -> None:
        # Flush-only handlers publish SSE before FastAPI's get_db() commits,
        # causing SSE listeners to fetch stale state from another session.
        await self.session.commit()

    async def _emit_system_event(
        self,
        conv: ChatConversation,
        *,
        actor: User,
        actor_part: ChatParticipant,
        event: dict[str, Any],
        conversation_payload: dict[str, Any] | None = None,
    ) -> None:
        sys_msg = await self._add_system_message(conv, actor=actor, event=event)
        now = datetime.now(UTC)
        actor_part.last_read_message_id = sys_msg.id
        actor_part.last_read_at = sys_msg.created_at
        actor_part.seen_at = now
        await self.session.flush()

        member_ids = await self._active_member_ids(conv.id)
        msg_read = (await self._hydrate_messages([sys_msg], viewer=actor))[0]
        await self._commit_before_publish()
        conv_event: dict[str, Any] = {"conversation_id": str(conv.id)}
        if conversation_payload:
            conv_event.update(conversation_payload)
        await publish_to_users(
            member_ids,
            "conversation.updated",
            conv_event,
        )
        await publish_to_users(
            member_ids,
            "message.new",
            {
                "conversation_id": str(conv.id),
                "message": msg_read.model_dump(mode="json"),
            },
        )

    async def _broadcast_message_event(
        self,
        event_name: str,
        msg: ChatMessage,
        sender_view: ChatMessageRead,
        members: Sequence[User],
        *,
        actor: User,
    ) -> None:
        if (
            msg.shared_page_id is not None
            or msg.nas_share_grant_id is not None
            or sender_view.poll is not None
        ):
            per_member_views = [
                (
                    member.id,
                    sender_view
                    if member.id == actor.id
                    else (await self._hydrate_messages([msg], viewer=member))[0],
                )
                for member in members
            ]
            await self._commit_before_publish()
            for member_id, member_view in per_member_views:
                await publish_to_users(
                    [member_id],
                    event_name,
                    {
                        "conversation_id": str(msg.conversation_id),
                        "message": member_view.model_dump(mode="json"),
                    },
                )
        else:
            await self._commit_before_publish()
            await publish_to_users(
                [m.id for m in members],
                event_name,
                {
                    "conversation_id": str(msg.conversation_id),
                    "message": sender_view.model_dump(mode="json"),
                },
            )

    async def _hydrate_pinned_rows(
        self,
        pin_rows: list[tuple[ChatPinnedMessage, ChatMessage]],
        *,
        viewer: User,
    ) -> list[ChatPinnedMessageRead]:
        if not pin_rows:
            return []
        hydrated_msgs = {
            mr.id: mr
            for mr in await self._hydrate_messages([msg for _pin, msg in pin_rows], viewer=viewer)
        }
        pinner_ids = list({pin.pinned_by_id for pin, _msg in pin_rows if pin.pinned_by_id})
        pinners: dict[uuid.UUID, User] = {}
        presence_map: dict[uuid.UUID, tuple[bool, datetime | None]] = {}
        if pinner_ids:
            pinners = {
                u.id: u
                for u in (
                    await self.session.scalars(select(User).where(User.id.in_(pinner_ids)))
                ).all()
            }
            presence_map = await resolve_presence(self.session, pinner_ids)
        return [
            ChatPinnedMessageRead(
                id=pin.id,
                conversation_id=pin.conversation_id,
                message_id=pin.message_id,
                message=hydrated_msgs[msg.id],
                pinned_by=(
                    _build_user_read(pinners[pin.pinned_by_id], presence_map)
                    if pin.pinned_by_id and pin.pinned_by_id in pinners
                    else None
                ),
                pinned_at=pin.created_at,
            )
            for pin, msg in pin_rows
        ]

    def _attachment_read(self, att: ChatAttachment) -> ChatAttachmentRead:
        return ChatAttachmentRead(
            id=att.id,
            message_id=att.message_id,
            filename=att.filename,
            content_type=att.content_type,
            size_bytes=att.size_bytes,
            is_image=att.is_image,
            content_url=f"{settings.api_v1_prefix}/messages/attachments/{att.id}/content",
            created_at=att.created_at,
        )

    async def _notify_mentions(
        self,
        conv: ChatConversation,
        actor: User,
        body: str,
        members: Sequence[User],
        *,
        previous_body: str = "",
    ) -> None:
        is_group = conv.kind == "group"
        targets = _resolve_mentioned_members(
            body,
            members,
            exclude_user_id=actor.id,
            is_group=is_group,
        )
        if not targets:
            return
        already_ids = (
            {
                t.id
                for t in _resolve_mentioned_members(
                    previous_body,
                    members,
                    exclude_user_id=actor.id,
                    is_group=is_group,
                )
            }
            if previous_body
            else set()
        )
        new_targets = [target for target in targets if target.id not in already_ids]
        if not new_targets:
            return
        preview = _excerpt_of(body, 120)
        if conv.kind == "group" and conv.title:
            kind = "chat_mention"
            params: dict[str, object] = {"conversation": conv.title, "preview": preview}
        else:
            kind = "chat_mention_direct"
            params = {"preview": preview}
        link = f"/messages?c={conv.id}"
        for target in new_targets:
            await notify(
                self.session,
                target.id,
                kind,
                params=params,
                link=link,
                actor=actor,
            )

    def _group_reactions(
        self,
        reactions: list[ChatReaction],
        users_by_id: dict[uuid.UUID, User],
        *,
        viewer_id: uuid.UUID,
    ) -> list[ChatReactionSummary]:
        grouped: dict[str, list[ChatReaction]] = defaultdict(list)
        for reaction in reactions:
            grouped[reaction.emoji].append(reaction)
        summaries: list[ChatReactionSummary] = []
        for emoji, items in grouped.items():
            reactors: list[ChatReactorRead] = []
            reacted_by_me = False
            for r in items:
                if r.user_id == viewer_id:
                    reacted_by_me = True
                u = users_by_id.get(r.user_id)
                if u is not None:
                    reactors.append(
                        ChatReactorRead(
                            user_id=u.id,
                            username=u.username,
                            full_name=u.full_name or "",
                        )
                    )
            summaries.append(
                ChatReactionSummary(
                    emoji=emoji,
                    count=len(items),
                    reacted_by_me=reacted_by_me,
                    users=reactors,
                )
            )
        return summaries

    async def _hydrate_messages(
        self,
        messages: list[ChatMessage],
        *,
        viewer: User,
    ) -> list[ChatMessageRead]:
        if not messages:
            return []

        msg_ids = [m.id for m in messages]
        reply_ids = list({m.reply_to_id for m in messages if m.reply_to_id is not None})
        page_ids = list({m.shared_page_id for m in messages if m.shared_page_id is not None})

        mention_tokens_by_msg: dict[uuid.UUID, list[str]] = {}
        mention_conv_ids: set[uuid.UUID] = set()
        for m in messages:
            if m.deleted_at is None and m.kind == "text" and "@" in m.body:
                tokens = extract_mention_names(m.body)
                if tokens:
                    mention_tokens_by_msg[m.id] = tokens
                    mention_conv_ids.add(m.conversation_id)

        member_usernames_by_conv: dict[uuid.UUID, dict[str, str]] = defaultdict(dict)
        conv_kinds_by_id: dict[uuid.UUID, str] = {}
        if mention_conv_ids:
            mention_rows = (
                await self.session.execute(
                    select(
                        ChatParticipant.conversation_id,
                        User.username,
                        ChatConversation.kind,
                    )
                    .join(ChatConversation, ChatConversation.id == ChatParticipant.conversation_id)
                    .join(User, User.id == ChatParticipant.user_id)
                    .where(
                        ChatParticipant.conversation_id.in_(mention_conv_ids),
                        ChatParticipant.left_at.is_(None),
                        User.is_active.is_(True),
                    )
                )
            ).all()
            for cid, uname, ckind in mention_rows:
                member_usernames_by_conv[cid][uname.lower()] = uname
                conv_kinds_by_id[cid] = ckind

        attachments_by_msg: dict[uuid.UUID, list[ChatAttachmentRead]] = defaultdict(list)
        att_rows = list(
            (
                await self.session.scalars(
                    select(ChatAttachment)
                    .where(ChatAttachment.message_id.in_(msg_ids))
                    .order_by(ChatAttachment.created_at.asc(), ChatAttachment.id.asc())
                )
            ).all()
        )
        for att in att_rows:
            attachments_by_msg[att.message_id].append(self._attachment_read(att))

        reactions_by_msg: dict[uuid.UUID, list[ChatReaction]] = defaultdict(list)
        reaction_rows = list(
            (
                await self.session.scalars(
                    select(ChatReaction)
                    .where(ChatReaction.message_id.in_(msg_ids))
                    .order_by(ChatReaction.created_at.asc())
                )
            ).all()
        )
        for reaction in reaction_rows:
            reactions_by_msg[reaction.message_id].append(reaction)

        pinned_ids = set(
            (
                await self.session.scalars(
                    select(ChatPinnedMessage.message_id).where(
                        ChatPinnedMessage.message_id.in_(msg_ids)
                    )
                )
            ).all()
        )

        polls_by_msg: dict[uuid.UUID, ChatPoll] = {}
        options_by_poll: dict[uuid.UUID, list[ChatPollOption]] = defaultdict(list)
        votes_by_option: dict[uuid.UUID, list[ChatPollVote]] = defaultdict(list)
        poll_rows = list(
            (
                await self.session.scalars(
                    select(ChatPoll).where(ChatPoll.message_id.in_(msg_ids))
                )
            ).all()
        )
        if poll_rows:
            polls_by_msg = {p.message_id: p for p in poll_rows}
            poll_ids = [p.id for p in poll_rows]
            for opt in (
                await self.session.scalars(
                    select(ChatPollOption)
                    .where(ChatPollOption.poll_id.in_(poll_ids))
                    .order_by(ChatPollOption.position.asc(), ChatPollOption.created_at.asc())
                )
            ).all():
                options_by_poll[opt.poll_id].append(opt)
            for vote in (
                await self.session.scalars(
                    select(ChatPollVote)
                    .where(ChatPollVote.poll_id.in_(poll_ids))
                    .order_by(ChatPollVote.created_at.asc())
                )
            ).all():
                votes_by_option[vote.option_id].append(vote)

        reply_msgs: dict[uuid.UUID, ChatMessage] = {}
        reply_att_counts: dict[uuid.UUID, int] = {}
        if reply_ids:
            for reply_msg in (
                await self.session.scalars(select(ChatMessage).where(ChatMessage.id.in_(reply_ids)))
            ).all():
                reply_msgs[reply_msg.id] = reply_msg
            cnt_rows = (
                await self.session.execute(
                    select(ChatAttachment.message_id, func.count(ChatAttachment.id))
                    .where(ChatAttachment.message_id.in_(reply_ids))
                    .group_by(ChatAttachment.message_id)
                )
            ).all()
            reply_att_counts = {mid: int(cnt) for mid, cnt in cnt_rows}

        user_ids: set[uuid.UUID] = set()
        for m in messages:
            if m.sender_id is not None:
                user_ids.add(m.sender_id)
        for reaction in reaction_rows:
            user_ids.add(reaction.user_id)
        for opt_votes in votes_by_option.values():
            for vote in opt_votes:
                user_ids.add(vote.user_id)
        for rm in reply_msgs.values():
            if rm.sender_id is not None:
                user_ids.add(rm.sender_id)

        users_by_id: dict[uuid.UUID, User] = {}
        presence_map: dict[uuid.UUID, tuple[bool, datetime | None]] = {}
        if user_ids:
            users_by_id = {
                u.id: u
                for u in (
                    await self.session.scalars(select(User).where(User.id.in_(user_ids)))
                ).all()
            }
            presence_map = await resolve_presence(self.session, user_ids)

        shared_pages: dict[uuid.UUID, ChatSharedPageRead] = {}
        if page_ids:
            permissions = PermissionService(self.session)
            page_rows = list(
                (
                    await self.session.scalars(select(WikiPage).where(WikiPage.id.in_(page_ids)))
                ).all()
            )
            space_ids = list({p.space_id for p in page_rows})
            spaces_by_id: dict[uuid.UUID, Space] = {}
            if space_ids:
                spaces_by_id = {
                    s.id: s
                    for s in (
                        await self.session.scalars(select(Space).where(Space.id.in_(space_ids)))
                    ).all()
                }
            for page in page_rows:
                if await permissions.can_view_page(page, viewer):
                    space = spaces_by_id.get(page.space_id)
                    shared_pages[page.id] = ChatSharedPageRead(
                        id=page.id,
                        accessible=True,
                        title=page.title,
                        slug=page.slug,
                        space_key=space.key if space else None,
                        space_name=space.name if space else None,
                        excerpt=_excerpt_of(page.content),
                    )
                else:
                    shared_pages[page.id] = ChatSharedPageRead(id=page.id, accessible=False)

        from app.modules.nas.chat import nas_cards_for

        nas_cards = await nas_cards_for(
            self.session,
            [m.nas_share_grant_id for m in messages if m.nas_share_grant_id is not None],
            viewer,
        )

        result: list[ChatMessageRead] = []
        for m in messages:
            is_deleted = m.deleted_at is not None
            sender_user = users_by_id.get(m.sender_id) if m.sender_id else None
            sender_read = _build_user_read(sender_user, presence_map) if sender_user else None

            reply_preview: ChatReplyPreview | None = None
            if m.reply_to_id and m.reply_to_id in reply_msgs:
                rm = reply_msgs[m.reply_to_id]
                r_sender = users_by_id.get(rm.sender_id) if rm.sender_id else None
                reply_preview = ChatReplyPreview(
                    id=rm.id,
                    sender_id=rm.sender_id,
                    sender_name=_display_name(r_sender) if r_sender else "User",
                    body="" if rm.deleted_at is not None else _excerpt_of(rm.body, 140),
                    is_deleted=rm.deleted_at is not None,
                    attachment_count=(
                        0 if rm.deleted_at is not None else reply_att_counts.get(rm.id, 0)
                    ),
                )

            nas_share: ChatNasShareRead | None = None
            if not is_deleted and m.nas_share_grant_id is not None:
                nas_share = nas_cards.get(m.nas_share_grant_id)

            shared_page: ChatSharedPageRead | None = None
            if not is_deleted and m.shared_page_id is not None:
                shared_page = shared_pages.get(
                    m.shared_page_id,
                    ChatSharedPageRead(id=m.shared_page_id, accessible=False),
                )

            msg_mentions: list[str] = []
            if m.id in mention_tokens_by_msg:
                conv_members = member_usernames_by_conv.get(m.conversation_id, {})
                is_group_conv = conv_kinds_by_id.get(m.conversation_id) == "group"
                for tok in mention_tokens_by_msg[m.id]:
                    if is_group_conv and tok in ALL_MENTION_TOKENS:
                        msg_mentions.append(tok)
                    elif tok in conv_members:
                        msg_mentions.append(conv_members[tok])

            poll_read: ChatPollRead | None = None
            if not is_deleted and m.id in polls_by_msg:
                p = polls_by_msg[m.id]
                opt_reads: list[ChatPollOptionRead] = []
                total_votes = 0
                unique_voters: set[uuid.UUID] = set()
                for opt in options_by_poll.get(p.id, []):
                    opt_votes = votes_by_option.get(opt.id, [])
                    total_votes += len(opt_votes)
                    voters: list[ChatPollVoterRead] = []
                    voted_by_me = False
                    for v in opt_votes:
                        unique_voters.add(v.user_id)
                        if v.user_id == viewer.id:
                            voted_by_me = True
                        voter_user = users_by_id.get(v.user_id)
                        if voter_user is not None:
                            voters.append(
                                ChatPollVoterRead(
                                    user_id=voter_user.id,
                                    username=voter_user.username,
                                    full_name=voter_user.full_name or "",
                                    avatar_url=_avatar_url_of(voter_user),
                                    avatar_crop=voter_user.avatar_crop,
                                    avatar_content_type=voter_user.avatar_content_type,
                                    avatar_updated_at=voter_user.avatar_updated_at,
                                )
                            )
                    opt_reads.append(
                        ChatPollOptionRead(
                            id=opt.id,
                            text=opt.text,
                            position=opt.position,
                            vote_count=len(opt_votes),
                            voted_by_me=voted_by_me,
                            voters=voters,
                        )
                    )
                poll_read = ChatPollRead(
                    id=p.id,
                    question=p.question,
                    allow_multiple=p.allow_multiple,
                    allow_add_options=p.allow_add_options,
                    is_closed=p.is_closed,
                    closed_at=p.closed_at,
                    total_votes=total_votes,
                    total_voters=len(unique_voters),
                    options=opt_reads,
                )

            result.append(
                ChatMessageRead(
                    id=m.id,
                    conversation_id=m.conversation_id,
                    sender_id=m.sender_id,
                    sender=sender_read,
                    kind="system" if m.kind == "system" else "text",
                    body="" if is_deleted else m.body,
                    system_event=m.system_event,
                    reply_to_id=m.reply_to_id,
                    reply_to=reply_preview,
                    shared_page=shared_page,
                    nas_share=nas_share,
                    link_preview=(
                        None
                        if is_deleted or not m.link_preview
                        else ChatLinkPreviewRead.model_validate(m.link_preview)
                    ),
                    poll=poll_read,
                    attachments=[] if is_deleted else attachments_by_msg.get(m.id, []),
                    reactions=(
                        []
                        if is_deleted
                        else self._group_reactions(
                            reactions_by_msg.get(m.id, []), users_by_id, viewer_id=viewer.id
                        )
                    ),
                    mentions=msg_mentions,
                    is_pinned=(not is_deleted and m.id in pinned_ids),
                    is_forwarded=bool(m.is_forwarded),
                    edited_at=m.edited_at,
                    deleted_at=m.deleted_at,
                    created_at=m.created_at,
                )
            )
        return result

    async def _hydrate_conversations(
        self,
        conversations: list[ChatConversation],
        *,
        viewer: User,
    ) -> list[ChatConversationRead]:
        if not conversations:
            return []

        conv_ids = [c.id for c in conversations]
        part_rows = list(
            (
                await self.session.scalars(
                    select(ChatParticipant)
                    .where(
                        ChatParticipant.conversation_id.in_(conv_ids),
                        ChatParticipant.left_at.is_(None),
                    )
                    .order_by(ChatParticipant.joined_at.asc())
                )
            ).all()
        )
        parts_by_conv: dict[uuid.UUID, list[ChatParticipant]] = defaultdict(list)
        my_part_by_conv: dict[uuid.UUID, ChatParticipant] = {}
        user_ids: set[uuid.UUID] = set()
        for p in part_rows:
            parts_by_conv[p.conversation_id].append(p)
            user_ids.add(p.user_id)
            if p.user_id == viewer.id:
                my_part_by_conv[p.conversation_id] = p

        users_by_id = {
            u.id: u
            for u in (await self.session.scalars(select(User).where(User.id.in_(user_ids)))).all()
        }
        presence_map = await resolve_presence(self.session, user_ids)

        last_msg_ids = [c.last_message_id for c in conversations if c.last_message_id is not None]
        last_msgs_by_id: dict[uuid.UUID, ChatMessageRead] = {}
        if last_msg_ids:
            raw_last_msgs = list(
                (
                    await self.session.scalars(
                        select(ChatMessage).where(ChatMessage.id.in_(last_msg_ids))
                    )
                ).all()
            )
            for mr in await self._hydrate_messages(raw_last_msgs, viewer=viewer):
                last_msgs_by_id[mr.id] = mr

        unread_rows = (
            await self.session.execute(
                select(ChatParticipant.conversation_id, func.count(ChatMessage.id))
                .join(
                    ChatMessage,
                    and_(
                        ChatMessage.conversation_id == ChatParticipant.conversation_id,
                        ChatMessage.kind == "text",
                        ChatMessage.deleted_at.is_(None),
                        or_(
                            ChatMessage.sender_id.is_(None),
                            ChatMessage.sender_id != viewer.id,
                        ),
                        or_(
                            ChatParticipant.last_read_at.is_(None),
                            ChatMessage.created_at > ChatParticipant.last_read_at,
                        ),
                    ),
                )
                .where(
                    ChatParticipant.user_id == viewer.id,
                    ChatParticipant.conversation_id.in_(conv_ids),
                    ChatParticipant.left_at.is_(None),
                )
                .group_by(ChatParticipant.conversation_id)
            )
        ).all()
        unread_map = {cid: int(cnt) for cid, cnt in unread_rows}

        pinned_rows = (
            await self.session.execute(
                select(ChatPinnedMessage.conversation_id, func.count(ChatPinnedMessage.id))
                .join(ChatMessage, ChatMessage.id == ChatPinnedMessage.message_id)
                .where(
                    ChatPinnedMessage.conversation_id.in_(conv_ids),
                    ChatMessage.deleted_at.is_(None),
                )
                .group_by(ChatPinnedMessage.conversation_id)
            )
        ).all()
        pinned_count_map = {cid: int(cnt) for cid, cnt in pinned_rows}

        now = datetime.now(UTC)
        items: list[ChatConversationRead] = []
        for conv in conversations:
            conv_parts = parts_by_conv.get(conv.id, [])
            part_reads: list[ChatParticipantRead] = []
            for p in conv_parts:
                u = users_by_id[p.user_id]
                role: ParticipantRole = (
                    "owner" if p.role == "owner" else ("admin" if p.role == "admin" else "member")
                )
                part_reads.append(
                    ChatParticipantRead(
                        user=_build_user_read(u, presence_map),
                        role=role,
                        joined_at=p.joined_at,
                        last_read_message_id=p.last_read_message_id,
                        last_read_at=p.last_read_at,
                        seen_at=p.seen_at,
                        nickname=p.nickname,
                    )
                )

            my_part = my_part_by_conv.get(conv.id)
            muted_until = _utc(my_part.muted_until) if my_part else None
            is_muted = bool(muted_until is not None and muted_until > now)
            kind: Literal["direct", "group"] = "group" if conv.kind == "group" else "direct"
            items.append(
                ChatConversationRead(
                    id=conv.id,
                    kind=kind,
                    title=conv.title,
                    theme_key=conv.theme_key,
                    pinned_count=pinned_count_map.get(conv.id, 0),
                    avatar_url=_group_avatar_url(conv),
                    avatar_updated_at=conv.avatar_updated_at,
                    participants=part_reads,
                    last_message=(
                        last_msgs_by_id.get(conv.last_message_id)
                        if conv.last_message_id is not None
                        else None
                    ),
                    last_message_at=conv.last_message_at,
                    unread_count=unread_map.get(conv.id, 0),
                    muted_until=muted_until,
                    is_muted=is_muted,
                    created_at=conv.created_at,
                )
            )
        return items


def _display_name_from_read(user: ChatUserRead) -> str:
    return user.full_name.strip() or user.username
