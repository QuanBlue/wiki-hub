"""Sharing NAS files and folders, and deciding who may open them.

The model follows the sharing dialogs people already know from office suites:
one shared *item* (a file or folder), any number of *grants* on it - specific
people, groups, chat conversations, "anyone signed in with the link", "anyone
with the link" - each with its own permission (view, or view and download) and
optional expiry. Only the owner manages grants; recipients cannot reshare.

Access is decided at read time, every time: group membership and conversation
membership are looked up live, so leaving a group or a chat ends access, and an
owner who is deactivated, loses ``use_nas`` or deletes the connection takes
every share of theirs offline at once.
"""

from __future__ import annotations

import secrets
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import (
    BadRequestError,
    NotFoundError,
    PermissionDeniedError,
    ValidationError,
)
from app.core.logging import get_logger
from app.core.security import hash_password
from app.models.message import ChatConversation, ChatParticipant
from app.models.nas import NasConnection, NasSharedItem, NasShareGrant
from app.models.permission import GlobalPermission, Group, GroupMember
from app.models.user import User
from app.modules.nas.client import NasEntry, NasError, NasTarget, get_backend
from app.modules.nas.connections import nas_error, target_for
from app.modules.nas.content import guess_content_type, is_previewable
from app.modules.nas.paths import join, name_of, normalize
from app.modules.nas.settings import NasSettingsService
from app.modules.notifications.service import notify
from app.modules.permissions.service import PermissionService
from app.schemas.nas import (
    NasEntryRead,
    NasGrantRead,
    NasGrantUpdate,
    NasItemAccessRead,
    NasItemRead,
    NasItemRef,
    NasLinkCreate,
    NasListingRead,
    NasOwnerRead,
    NasPrincipalRead,
    NasRecipientCandidate,
    NasShareCreate,
    NasSharedWithMeRead,
    NasShareResult,
    NasViewRead,
)
from app.services.audit import AuditService

logger = get_logger(__name__)

_RANK = {"view": 1, "download": 2}
#: A group share notifies at most this many members; the rest still get access.
_MAX_GROUP_NOTIFICATIONS = 500


def _now() -> datetime:
    return datetime.now(UTC)


def _expiry(days: int | None) -> datetime | None:
    return _now() + timedelta(days=days) if days else None


def is_active_grant(grant: NasShareGrant, now: datetime | None = None) -> bool:
    now = now or _now()
    return grant.revoked_at is None and (grant.expires_at is None or grant.expires_at > now)


def best(permissions: Iterable[str]) -> str | None:
    ranked = sorted(permissions, key=lambda value: _RANK.get(value, 0), reverse=True)
    return ranked[0] if ranked else None


def avatar_url_of(user: User) -> str | None:
    if user.avatar_url:
        return user.avatar_url
    if user.avatar_object_key:
        return f"{settings.api_v1_prefix}/users/{user.id}/avatar"
    return None


def display_name(user: User) -> str:
    return (user.full_name or "").strip() or user.username


def owner_read(user: User) -> NasOwnerRead:
    return NasOwnerRead(
        id=user.id,
        username=user.username,
        full_name=user.full_name or "",
        avatar_url=avatar_url_of(user),
    )


def entry_read(entry: NasEntry, root: str = "") -> NasEntryRead:
    """An entry with its path made relative to ``root`` (a shared folder)."""
    relative = entry.path
    if root:
        relative = entry.path[len(root) :].lstrip("/") if entry.path.startswith(root) else ""
    return NasEntryRead(
        name=entry.name,
        path=relative,
        is_dir=entry.is_dir,
        size=entry.size,
        modified_at=entry.modified_at,
        content_type=None if entry.is_dir else guess_content_type(entry.name),
    )


def link_path(grant: NasShareGrant) -> str | None:
    if grant.kind == "public":
        return f"/share/nas/{grant.token}"
    if grant.kind == "organization":
        return f"/nas/link/{grant.token}"
    return None


@dataclass(slots=True)
class Usable:
    """A shared item that may be read right now, with what reading it needs."""

    item: NasSharedItem
    owner: User
    connection: NasConnection


class NasAccessResolver:
    """Answers "may this person open this item, and how?" - always live."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def group_ids(self, user_id: uuid.UUID) -> set[uuid.UUID]:
        rows = await self.session.scalars(
            select(GroupMember.group_id)
            .join(Group, Group.id == GroupMember.group_id)
            .where(GroupMember.user_id == user_id, Group.is_active.is_(True))
        )
        return set(rows.all())

    async def conversation_ids(self, user_id: uuid.UUID) -> set[uuid.UUID]:
        rows = await self.session.scalars(
            select(ChatParticipant.conversation_id).where(
                ChatParticipant.user_id == user_id, ChatParticipant.left_at.is_(None)
            )
        )
        return set(rows.all())

    async def grants_for(
        self,
        item_ids: list[uuid.UUID],
        user: User | None,
        *,
        link_token: str | None = None,
    ) -> dict[uuid.UUID, list[NasShareGrant]]:
        """Active grants on ``item_ids`` that let ``user`` (or the link holder) in."""
        if not item_ids:
            return {}
        clauses = []
        if user is not None:
            clauses.append(NasShareGrant.user_id == user.id)
            groups = await self.group_ids(user.id)
            if groups:
                clauses.append(NasShareGrant.group_id.in_(groups))
            conversations = await self.conversation_ids(user.id)
            if conversations:
                clauses.append(NasShareGrant.conversation_id.in_(conversations))
            if link_token:
                clauses.append(
                    (NasShareGrant.kind == "organization") & (NasShareGrant.token == link_token)
                )
        if not clauses:
            return {}
        now = _now()
        rows = (
            await self.session.scalars(
                select(NasShareGrant).where(
                    NasShareGrant.item_id.in_(item_ids),
                    NasShareGrant.revoked_at.is_(None),
                    or_(NasShareGrant.expires_at.is_(None), NasShareGrant.expires_at > now),
                    or_(*clauses),
                )
            )
        ).all()
        found: dict[uuid.UUID, list[NasShareGrant]] = {}
        for grant in rows:
            found.setdefault(grant.item_id, []).append(grant)
        return found

    async def permission(
        self, item: NasSharedItem, user: User | None, *, link_token: str | None = None
    ) -> tuple[str | None, list[NasShareGrant]]:
        if user is not None and user.id == item.owner_id:
            return "download", []
        grants = (await self.grants_for([item.id], user, link_token=link_token)).get(item.id, [])
        return best(grant.permission for grant in grants), grants

    async def usable(self, item: NasSharedItem) -> Usable:
        """The item's owner and connection, or ``NotFoundError`` when it went offline."""
        unavailable = NotFoundError(
            "This shared item is no longer available.", code="nas_item_unavailable"
        )
        current = await NasSettingsService(self.session).get()
        if not current.enabled:
            raise unavailable
        owner = await self.session.get(User, item.owner_id)
        if owner is None or not owner.is_active:
            raise unavailable
        if not await PermissionService(self.session).has_global(owner, GlobalPermission.use_nas):
            raise unavailable
        connection = await self.session.get(NasConnection, item.connection_id)
        if connection is None or not connection.is_active:
            raise unavailable
        return Usable(item=item, owner=owner, connection=connection)


class NasSharingService:
    def __init__(self, session: AsyncSession, user: User, audit: AuditService) -> None:
        self.session = session
        self.user = user
        self.audit = audit
        self.settings = NasSettingsService(session)
        self.access = NasAccessResolver(session)

    # --- reading helpers ---------------------------------------------------

    async def _owned_connection(self, connection_id: uuid.UUID) -> NasConnection:
        connection = await self.session.get(NasConnection, connection_id)
        if connection is None or connection.owner_id != self.user.id:
            raise NotFoundError("NAS connection not found.")
        if not connection.is_active:
            raise BadRequestError("This NAS connection is paused.", code="nas_connection_paused")
        return connection

    async def _owned_item(self, item_id: uuid.UUID) -> NasSharedItem:
        item = await self.session.get(NasSharedItem, item_id)
        if item is None or item.owner_id != self.user.id:
            raise NotFoundError("Shared item not found.")
        return item

    async def _owned_grant(self, grant_id: uuid.UUID) -> tuple[NasShareGrant, NasSharedItem]:
        grant = await self.session.get(NasShareGrant, grant_id)
        if grant is None or grant.revoked_at is not None:
            raise NotFoundError("Share not found.")
        item = await self._owned_item(grant.item_id)
        return grant, item

    async def _principals(self, grants: list[NasShareGrant]) -> dict[uuid.UUID, NasPrincipalRead]:
        """Display names for the people, groups and conversations behind grants."""
        out: dict[uuid.UUID, NasPrincipalRead] = {}
        user_ids = {g.user_id for g in grants if g.user_id}
        group_ids = {g.group_id for g in grants if g.group_id}
        conversation_ids = {g.conversation_id for g in grants if g.conversation_id}
        if user_ids:
            for person in (
                await self.session.scalars(select(User).where(User.id.in_(user_ids)))
            ).all():
                out[person.id] = NasPrincipalRead(
                    id=person.id,
                    name=display_name(person),
                    detail=f"@{person.username}",
                    avatar_url=avatar_url_of(person),
                )
        if group_ids:
            counts: dict = dict(
                (
                    await self.session.execute(
                        select(GroupMember.group_id, func.count())
                        .where(GroupMember.group_id.in_(group_ids))
                        .group_by(GroupMember.group_id)
                    )
                )
                .tuples()
                .all()
            )
            for group in (
                await self.session.scalars(select(Group).where(Group.id.in_(group_ids)))
            ).all():
                out[group.id] = NasPrincipalRead(
                    id=group.id, name=group.name, detail=str(int(counts.get(group.id, 0)))
                )
        if conversation_ids:
            titles = await self._conversation_titles(conversation_ids)
            for conversation_id, title in titles.items():
                out[conversation_id] = NasPrincipalRead(id=conversation_id, name=title)
        return out

    async def _conversation_titles(self, ids: Iterable[uuid.UUID]) -> dict[uuid.UUID, str]:
        """A conversation's title, or for a direct chat the other person's name."""
        ids = list(ids)
        if not ids:
            return {}
        conversations = (
            await self.session.scalars(select(ChatConversation).where(ChatConversation.id.in_(ids)))
        ).all()
        titles: dict[uuid.UUID, str] = {}
        direct_ids = [c.id for c in conversations if c.kind == "direct" or not c.title]
        names: dict[uuid.UUID, list[str]] = {}
        if direct_ids:
            rows = (
                await self.session.execute(
                    select(ChatParticipant.conversation_id, User)
                    .join(User, User.id == ChatParticipant.user_id)
                    .where(
                        ChatParticipant.conversation_id.in_(direct_ids),
                        ChatParticipant.left_at.is_(None),
                        ChatParticipant.user_id != self.user.id,
                    )
                )
            ).all()
            for conversation_id, person in rows:
                names.setdefault(conversation_id, []).append(display_name(person))
        for conversation in conversations:
            if conversation.title:
                titles[conversation.id] = conversation.title
            else:
                titles[conversation.id] = (
                    ", ".join(sorted(names.get(conversation.id, []))) or "Chat"
                )
        return titles

    def _grant_read(
        self, grant: NasShareGrant, principals: dict[uuid.UUID, NasPrincipalRead]
    ) -> NasGrantRead:
        principal_id = grant.user_id or grant.group_id or grant.conversation_id
        return NasGrantRead(
            id=grant.id,
            kind=grant.kind,
            permission=grant.permission,
            principal=principals.get(principal_id) if principal_id else None,
            link_path=link_path(grant),
            has_password=bool(grant.password_hash),
            expires_at=grant.expires_at,
            is_expired=bool(grant.expires_at and grant.expires_at <= _now()),
            view_count=grant.view_count,
            created_at=grant.created_at,
        )

    async def _item_read(
        self, item: NasSharedItem, owner: User | None = None, connection_name: str | None = None
    ) -> NasItemRead:
        owner = owner or await self.session.get(User, item.owner_id)
        assert owner is not None
        return NasItemRead(
            id=item.id,
            name=item.name,
            path=item.path if owner.id == self.user.id else "",
            is_dir=item.is_dir,
            size_bytes=item.size_bytes,
            modified_at=item.modified_at,
            content_type=None if item.is_dir else guess_content_type(item.name),
            owner=owner_read(owner),
            connection_name=connection_name if owner.id == self.user.id else None,
            created_at=item.created_at,
        )

    async def _access_read(self, item: NasSharedItem) -> NasItemAccessRead:
        grants = list(
            (
                await self.session.scalars(
                    select(NasShareGrant)
                    .where(NasShareGrant.item_id == item.id, NasShareGrant.revoked_at.is_(None))
                    .order_by(NasShareGrant.created_at)
                )
            ).all()
        )
        principals = await self._principals(grants)
        connection = await self.session.get(NasConnection, item.connection_id)
        base = await self._item_read(item, self.user, connection.name if connection else None)
        return NasItemAccessRead(
            **base.model_dump(),
            connection_id=item.connection_id,
            grants=[self._grant_read(grant, principals) for grant in grants],
        )

    # --- owner: creating and managing shares ---------------------------------

    async def _item_for(self, ref: NasItemRef) -> NasSharedItem:
        """The shared-item row for ``ref``, created (or refreshed) from the NAS."""
        await self.settings.require_use(self.user)
        connection = await self._owned_connection(ref.connection_id)
        path = normalize(ref.path)
        target = await target_for(self.session, connection)
        try:
            entry = await get_backend().stat(target, path)
        except NasError as exc:
            raise nas_error(exc) from exc
        item = (
            await self.session.scalars(
                select(NasSharedItem).where(
                    NasSharedItem.connection_id == connection.id, NasSharedItem.path == path
                )
            )
        ).first()
        name = entry.name if path else connection.share_name
        if item is None:
            item = NasSharedItem(
                id=uuid.uuid4(),
                owner_id=self.user.id,
                connection_id=connection.id,
                path=path,
                name=name[:255],
                is_dir=entry.is_dir,
                size_bytes=entry.size,
                modified_at=entry.modified_at,
            )
            self.session.add(item)
        else:
            item.name = name[:255]
            item.is_dir = entry.is_dir
            item.size_bytes = entry.size
            item.modified_at = entry.modified_at
        await self.session.flush()
        return item

    async def lookup(self, connection_id: uuid.UUID, path: str) -> NasItemAccessRead | None:
        await self.settings.require_use(self.user)
        connection = await self.session.get(NasConnection, connection_id)
        if connection is None or connection.owner_id != self.user.id:
            raise NotFoundError("NAS connection not found.")
        item = (
            await self.session.scalars(
                select(NasSharedItem).where(
                    NasSharedItem.connection_id == connection_id,
                    NasSharedItem.path == normalize(path),
                )
            )
        ).first()
        return await self._access_read(item) if item is not None else None

    async def _existing_grant(self, item: NasSharedItem, **target: object) -> NasShareGrant | None:
        conditions = [
            NasShareGrant.item_id == item.id,
            NasShareGrant.revoked_at.is_(None),
        ]
        for column, value in target.items():
            conditions.append(getattr(NasShareGrant, column) == value)
        return (await self.session.scalars(select(NasShareGrant).where(*conditions))).first()

    async def share(self, payload: NasShareCreate) -> NasShareResult:
        item = await self._item_for(payload)
        expires_at = _expiry(payload.expires_in_days)
        skipped: list[str] = []
        notified_users: dict[uuid.UUID, User] = {}
        direct_grants: list[tuple[NasShareGrant, User]] = []
        conversation_grants: list[NasShareGrant] = []
        granted: list[str] = []

        seen: set[tuple[str, uuid.UUID]] = set()
        for recipient in payload.recipients:
            key = (recipient.kind, recipient.id)
            if key in seen:
                continue
            seen.add(key)
            if recipient.kind == "user":
                person = await self.session.get(User, recipient.id)
                if person is None or not person.is_active or person.id == self.user.id:
                    skipped.append(str(recipient.id))
                    continue
                grant = await self._upsert(item, payload, expires_at, user_id=person.id)
                notified_users[person.id] = person
                direct_grants.append((grant, person))
                granted.append(f"user:{person.username}")
            elif recipient.kind == "group":
                group = await self.session.get(Group, recipient.id)
                if group is None or not group.is_active:
                    skipped.append(str(recipient.id))
                    continue
                await self._upsert(item, payload, expires_at, group_id=group.id)
                members = (
                    await self.session.scalars(
                        select(User)
                        .join(GroupMember, GroupMember.user_id == User.id)
                        .where(
                            GroupMember.group_id == group.id,
                            User.is_active.is_(True),
                            User.id != self.user.id,
                        )
                        .limit(_MAX_GROUP_NOTIFICATIONS)
                    )
                ).all()
                for member in members:
                    notified_users.setdefault(member.id, member)
                granted.append(f"group:{group.name}")
            else:
                conversation = await self.session.get(ChatConversation, recipient.id)
                participant = (
                    await self.session.scalars(
                        select(ChatParticipant).where(
                            ChatParticipant.conversation_id == recipient.id,
                            ChatParticipant.user_id == self.user.id,
                            ChatParticipant.left_at.is_(None),
                        )
                    )
                ).first()
                if conversation is None or participant is None:
                    skipped.append(str(recipient.id))
                    continue
                grant = await self._upsert(
                    item, payload, expires_at, conversation_id=conversation.id
                )
                conversation_grants.append(grant)
                granted.append(f"conversation:{conversation.id}")

        if not granted:
            raise ValidationError(
                "None of the chosen people, groups or chats could receive this share.",
                code="nas_no_recipients",
            )
        await self.session.flush()

        for person in notified_users.values():
            await notify(
                self.session,
                person.id,
                "nas_shared",
                params={"name": item.name, "is_dir": "1" if item.is_dir else "0"},
                link=f"/nas/shared/{item.id}",
                actor=self.user,
            )
        await self._post_messages(payload.message, direct_grants, conversation_grants)
        await self.audit.record(
            "nas_share_granted",
            entity_type="nas_shared_item",
            entity_id=item.id,
            entity_label=item.name,
            details={
                "path": item.path,
                "recipients": granted,
                "permission": payload.permission,
                "expires_in_days": payload.expires_in_days,
            },
        )
        return NasShareResult(item=await self._access_read(item), skipped=skipped)

    async def _upsert(
        self,
        item: NasSharedItem,
        payload: NasShareCreate,
        expires_at: datetime | None,
        **target: uuid.UUID,
    ) -> NasShareGrant:
        """Sharing again with the same recipient updates their existing grant."""
        (kind,) = (
            {"user_id": "user", "group_id": "group", "conversation_id": "conversation"}[column]
            for column in target
        )
        grant = await self._existing_grant(item, **target)
        if grant is None:
            grant = NasShareGrant(
                id=uuid.uuid4(),
                item_id=item.id,
                kind=kind,
                permission=payload.permission,
                expires_at=expires_at,
                created_by_id=self.user.id,
                created_at=_now(),
                **target,
            )
            self.session.add(grant)
        else:
            grant.permission = payload.permission
            grant.expires_at = expires_at
        return grant

    async def _post_messages(
        self,
        note: str | None,
        direct: list[tuple[NasShareGrant, User]],
        conversations: list[NasShareGrant],
    ) -> None:
        """Drop a card into each chat so recipients find the share where they talk."""
        from app.modules.messages.service import MessageService

        messages = MessageService(self.session)
        if not await messages.is_enabled():
            return
        body = (note or "").strip()
        for grant, person in direct:
            try:
                conversation = await messages.get_or_create_direct(self.user, person.id)
                await messages.send_message(
                    self.user, conversation.id, body=body, nas_share_grant_id=grant.id
                )
            except (PermissionDeniedError, NotFoundError, BadRequestError):
                logger.info("nas.share_message_skipped", recipient=str(person.id))
        for grant in conversations:
            assert grant.conversation_id is not None
            try:
                await messages.send_message(
                    self.user, grant.conversation_id, body=body, nas_share_grant_id=grant.id
                )
            except (PermissionDeniedError, NotFoundError, BadRequestError):
                logger.info("nas.share_message_skipped", conversation=str(grant.conversation_id))

    async def share_to_conversation(
        self,
        conversation_id: uuid.UUID,
        ref: NasItemRef,
        *,
        permission: str,
        expires_in_days: int | None,
    ) -> NasShareGrant:
        """The chat composer's "From NAS" button: grant the conversation, no message yet."""
        payload = NasShareCreate(
            connection_id=ref.connection_id,
            path=ref.path,
            recipients=[{"kind": "conversation", "id": conversation_id}],
            permission=permission,
            expires_in_days=expires_in_days,
        )
        item = await self._item_for(payload)
        grant = await self._upsert(
            item, payload, _expiry(expires_in_days), conversation_id=conversation_id
        )
        await self.session.flush()
        await self.audit.record(
            "nas_share_granted",
            entity_type="nas_shared_item",
            entity_id=item.id,
            entity_label=item.name,
            details={
                "path": item.path,
                "recipients": [f"conversation:{conversation_id}"],
                "permission": permission,
                "expires_in_days": expires_in_days,
            },
        )
        return grant

    async def create_link(self, payload: NasLinkCreate) -> NasItemAccessRead:
        current = await self.settings.require_use(self.user)
        if payload.kind == "public" and not current.public_links_enabled:
            raise PermissionDeniedError(
                "Public links are turned off by your administrator.", code="nas_public_disabled"
            )
        if payload.kind == "organization" and not current.organization_links_enabled:
            raise PermissionDeniedError(
                "Organisation links are turned off by your administrator.",
                code="nas_organization_disabled",
            )
        days = self._link_days(payload.kind, payload.expires_in_days, current.max_public_link_days)
        item = await self._item_for(payload)
        password = (payload.password or "").strip()
        if password and payload.kind != "public":
            raise ValidationError(
                "Only public links can have a password.", code="nas_password_not_allowed"
            )
        grant = NasShareGrant(
            id=uuid.uuid4(),
            item_id=item.id,
            kind=payload.kind,
            permission=payload.permission,
            token=secrets.token_urlsafe(32),
            password_hash=hash_password(password) if password else None,
            expires_at=_expiry(days),
            created_by_id=self.user.id,
            created_at=_now(),
        )
        self.session.add(grant)
        await self.session.flush()
        await self.audit.record(
            "nas_link_created",
            entity_type="nas_shared_item",
            entity_id=item.id,
            entity_label=item.name,
            details={
                "path": item.path,
                "kind": payload.kind,
                "permission": payload.permission,
                "expires_in_days": days,
                "password": bool(password),
            },
        )
        return await self._access_read(item)

    @staticmethod
    def _link_days(kind: str, days: int | None, max_days: int | None) -> int | None:
        if kind != "public" or max_days is None:
            return days
        if days is None:
            return max_days
        if days > max_days:
            raise ValidationError(
                f"Public links may last at most {max_days} days.", code="nas_link_too_long"
            )
        return days

    async def access_of(self, item_id: uuid.UUID) -> NasItemAccessRead:
        await self.settings.require_use(self.user)
        return await self._access_read(await self._owned_item(item_id))

    async def update_grant(self, grant_id: uuid.UUID, payload: NasGrantUpdate) -> NasItemAccessRead:
        current = await self.settings.require_use(self.user)
        grant, item = await self._owned_grant(grant_id)
        changed: dict[str, object] = {}
        if payload.permission is not None and payload.permission != grant.permission:
            grant.permission = payload.permission
            changed["permission"] = payload.permission
        if payload.clear_expiration:
            if grant.kind == "public" and current.max_public_link_days is not None:
                raise ValidationError(
                    f"Public links may last at most {current.max_public_link_days} days.",
                    code="nas_link_too_long",
                )
            grant.expires_at = None
            changed["expires_at"] = None
        elif payload.expires_in_days is not None:
            days = self._link_days(
                grant.kind, payload.expires_in_days, current.max_public_link_days
            )
            grant.expires_at = _expiry(days)
            changed["expires_in_days"] = days
        if payload.clear_password or payload.password:
            if grant.kind != "public":
                raise ValidationError(
                    "Only public links can have a password.", code="nas_password_not_allowed"
                )
            if payload.clear_password:
                grant.password_hash = None
                changed["password"] = False
            elif payload.password and payload.password.strip():
                grant.password_hash = hash_password(payload.password.strip())
                changed["password"] = True
        await self.session.flush()
        if changed:
            await self.audit.record(
                "nas_share_updated",
                entity_type="nas_shared_item",
                entity_id=item.id,
                entity_label=item.name,
                details={"grant": str(grant.id), "kind": grant.kind, **changed},
            )
        return await self._access_read(item)

    async def revoke_grant(self, grant_id: uuid.UUID) -> NasItemAccessRead:
        grant, item = await self._owned_grant(grant_id)
        grant.revoked_at = _now()
        await self.session.flush()
        await self.audit.record(
            "nas_share_revoked",
            entity_type="nas_shared_item",
            entity_id=item.id,
            entity_label=item.name,
            details={"grant": str(grant.id), "kind": grant.kind},
        )
        return await self._access_read(item)

    async def stop_sharing(self, item_id: uuid.UUID) -> None:
        item = await self._owned_item(item_id)
        now = _now()
        grants = (
            await self.session.scalars(
                select(NasShareGrant).where(
                    NasShareGrant.item_id == item.id, NasShareGrant.revoked_at.is_(None)
                )
            )
        ).all()
        for grant in grants:
            grant.revoked_at = now
        await self.session.flush()
        await self.audit.record(
            "nas_share_revoked",
            entity_type="nas_shared_item",
            entity_id=item.id,
            entity_label=item.name,
            details={"all": True, "count": len(grants)},
        )

    async def shared_by_me(self) -> list[NasItemAccessRead]:
        await self.settings.require_use(self.user)
        items = (
            await self.session.scalars(
                select(NasSharedItem)
                .where(
                    NasSharedItem.owner_id == self.user.id,
                    NasSharedItem.id.in_(
                        select(NasShareGrant.item_id).where(NasShareGrant.revoked_at.is_(None))
                    ),
                )
                .order_by(NasSharedItem.updated_at.desc())
            )
        ).all()
        return [await self._access_read(item) for item in items]

    async def shared_with_me(self) -> list[NasSharedWithMeRead]:
        """Items others shared with this person, their groups or their chats."""
        await self.settings.require_enabled()
        candidate_ids = (
            await self.session.scalars(
                select(NasSharedItem.id).where(NasSharedItem.owner_id != self.user.id)
            )
        ).all()
        grants_by_item = await self.access.grants_for(list(candidate_ids), self.user)
        if not grants_by_item:
            return []
        items = (
            await self.session.scalars(
                select(NasSharedItem).where(NasSharedItem.id.in_(list(grants_by_item)))
            )
        ).all()
        all_grants = [g for grants in grants_by_item.values() for g in grants]
        principals = await self._principals(all_grants)
        out: list[NasSharedWithMeRead] = []
        for item in items:
            try:
                usable = await self.access.usable(item)
            except NotFoundError:
                continue
            grants = grants_by_item[item.id]
            via: list[str] = []
            for grant in grants:
                if grant.kind == "user":
                    via.append("direct")
                else:
                    principal_id = grant.group_id or grant.conversation_id
                    principal = principals.get(principal_id) if principal_id else None
                    via.append(f"{grant.kind}:{principal.name if principal else ''}")
            expiries = [g.expires_at for g in grants]
            base = await self._item_read(item, usable.owner)
            out.append(
                NasSharedWithMeRead(
                    **base.model_dump(),
                    permission=best(g.permission for g in grants) or "view",
                    shared_at=max(g.created_at for g in grants),
                    via=sorted(set(via)),
                    expires_at=None
                    if any(e is None for e in expiries)
                    else max(e for e in expiries if e is not None),
                )
            )
        out.sort(key=lambda row: row.shared_at, reverse=True)
        return out

    async def candidates(self, query: str) -> list[NasRecipientCandidate]:
        """People, groups and this person's own chats to offer in the share picker."""
        await self.settings.require_use(self.user)
        term = query.strip().lstrip("@")
        like = "%" + term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        out: list[NasRecipientCandidate] = []

        user_stmt = select(User).where(User.is_active.is_(True), User.id != self.user.id)
        if term:
            user_stmt = user_stmt.where(
                or_(User.username.ilike(like, escape="\\"), User.full_name.ilike(like, escape="\\"))
            )
        for person in (
            await self.session.scalars(user_stmt.order_by(User.full_name, User.username).limit(8))
        ).all():
            out.append(
                NasRecipientCandidate(
                    kind="user",
                    id=person.id,
                    name=display_name(person),
                    detail=f"@{person.username}",
                    avatar_url=avatar_url_of(person),
                )
            )

        group_stmt = select(Group).where(Group.is_active.is_(True))
        if term:
            group_stmt = group_stmt.where(Group.name.ilike(like, escape="\\"))
        groups = (await self.session.scalars(group_stmt.order_by(Group.name).limit(8))).all()
        if groups:
            counts: dict = dict(
                (
                    await self.session.execute(
                        select(GroupMember.group_id, func.count())
                        .where(GroupMember.group_id.in_([g.id for g in groups]))
                        .group_by(GroupMember.group_id)
                    )
                )
                .tuples()
                .all()
            )
            for group in groups:
                out.append(
                    NasRecipientCandidate(
                        kind="group",
                        id=group.id,
                        name=group.name,
                        detail=str(int(counts.get(group.id, 0))),
                    )
                )

        conversation_ids = await self.access.conversation_ids(self.user.id)
        if conversation_ids:
            titles = await self._conversation_titles(conversation_ids)
            group_chats = {
                c.id
                for c in (
                    await self.session.scalars(
                        select(ChatConversation).where(
                            ChatConversation.id.in_(conversation_ids),
                            ChatConversation.kind == "group",
                        )
                    )
                ).all()
            }
            matches = [
                (conversation_id, title)
                for conversation_id, title in titles.items()
                if conversation_id in group_chats and (not term or term.lower() in title.lower())
            ]
            for conversation_id, title in sorted(matches, key=lambda pair: pair[1].lower())[:8]:
                out.append(
                    NasRecipientCandidate(kind="conversation", id=conversation_id, name=title)
                )
        return out

    # --- recipients and owner: opening a shared item ------------------------

    async def _readable(
        self, item_id: uuid.UUID, link_token: str | None
    ) -> tuple[Usable, str, list[NasShareGrant]]:
        item = await self.session.get(NasSharedItem, item_id)
        if item is None:
            raise NotFoundError("Shared item not found.")
        permission, grants = await self.access.permission(item, self.user, link_token=link_token)
        if permission is None:
            raise NotFoundError("Shared item not found.")
        return await self.access.usable(item), permission, grants

    async def view(
        self, item_id: uuid.UUID, sub_path: str | None, *, link_token: str | None = None
    ) -> NasViewRead:
        usable, permission, grants = await self._readable(item_id, link_token)
        for grant in grants:
            if grant.kind == "organization":
                grant.view_count += 1
        item = await self._item_read(usable.item, usable.owner, usable.connection.name)
        view = await describe(
            self.session,
            usable,
            item,
            permission,
            sub_path,
            is_owner=usable.owner.id == self.user.id,
        )
        await self.session.flush()
        return view

    async def view_link(self, token: str, sub_path: str | None) -> NasViewRead:
        grant = (
            await self.session.scalars(
                select(NasShareGrant).where(
                    NasShareGrant.token == token, NasShareGrant.kind == "organization"
                )
            )
        ).first()
        if grant is None or not is_active_grant(grant):
            raise NotFoundError("This link does not exist, has expired or was turned off.")
        current = await self.settings.require_enabled()
        if not current.organization_links_enabled:
            raise NotFoundError("This link does not exist, has expired or was turned off.")
        return await self.view(grant.item_id, sub_path, link_token=token)

    async def open_content(
        self,
        item_id: uuid.UUID,
        sub_path: str | None,
        *,
        download: bool,
        link_token: str | None = None,
    ) -> tuple[NasTarget, NasEntry, bool]:
        usable, permission, _ = await self._readable(item_id, link_token)
        if link_token and not (await self.settings.get()).organization_links_enabled:
            raise NotFoundError("Shared item not found.")
        target, entry, inline = await open_for_reading(
            self.session, usable, permission, sub_path, download=download
        )
        if download:
            await self.audit.record(
                "nas_file_downloaded",
                entity_type="nas_shared_item",
                entity_id=usable.item.id,
                entity_label=entry.name,
                details={"path": entry.path, "owner": usable.owner.username},
            )
        return target, entry, inline

    async def open_media(
        self,
        item_id: uuid.UUID,
        sub_path: str | None,
        *,
        link_token: str | None = None,
    ) -> tuple[NasTarget, NasEntry, bool]:
        """Resolve a shared video file for subtitle/audio track inspection.

        Returns ``(target, entry, allow_siblings)``; sibling ``.srt``/``.vtt``
        files are only accessible when the shared root itself is a folder.
        """
        usable, permission, _ = await self._readable(item_id, link_token)
        if link_token and not (await self.settings.get()).organization_links_enabled:
            raise NotFoundError("Shared item not found.")
        target, entry, _inline = await open_for_reading(
            self.session, usable, permission, sub_path, download=False
        )
        return target, entry, bool(usable.item.is_dir)


def _target_path(item: NasSharedItem, sub_path: str | None) -> str:
    sub = normalize(sub_path)
    if not item.is_dir:
        if sub:
            raise NotFoundError("Shared item not found.")
        return item.path
    return join(item.path, sub)


async def describe(
    session: AsyncSession,
    usable: Usable,
    item: NasItemRead,
    permission: str,
    sub_path: str | None,
    *,
    is_owner: bool,
) -> NasViewRead:
    """The live state of a shared item (or a path inside a shared folder)."""
    path = _target_path(usable.item, sub_path)
    relative = normalize(sub_path) if usable.item.is_dir else ""
    view = NasViewRead(item=item, permission=permission, is_owner=is_owner, available=True)
    try:
        target = await target_for(session, usable.connection)
        entry = await get_backend().stat(target, path)
        if entry.is_dir:
            listing = await get_backend().list_dir(target, path)
            view.listing = NasListingRead(
                path=relative,
                entries=[entry_read(e, usable.item.path) for e in listing.entries],
                truncated=listing.truncated,
            )
        else:
            view.entry = entry_read(entry, usable.item.path)
            if not usable.item.path:
                view.entry.path = entry.path
        if path == usable.item.path and not entry.is_dir:
            view.current_size = entry.size
            view.current_modified_at = entry.modified_at
            view.changed_since_shared = entry.size != usable.item.size_bytes or (
                entry.modified_at is not None
                and usable.item.modified_at is not None
                and abs((entry.modified_at - usable.item.modified_at).total_seconds()) > 1
            )
    except NasError as exc:
        view.available = False
        view.unavailable_reason = exc.code
    except (ValidationError, BadRequestError) as exc:
        view.available = False
        view.unavailable_reason = exc.code
    return view


async def open_for_reading(
    session: AsyncSession,
    usable: Usable,
    permission: str,
    sub_path: str | None,
    *,
    download: bool,
) -> tuple[NasTarget, NasEntry, bool]:
    """Check the permission against the request and stat the file to stream."""
    path = _target_path(usable.item, sub_path)
    name = name_of(path) or usable.item.name
    previewable = is_previewable(name)
    if download and permission != "download":
        raise PermissionDeniedError(
            "You may view this file but not download it.", code="nas_download_not_allowed"
        )
    if not download and not previewable and permission != "download":
        raise PermissionDeniedError(
            "This file type cannot be previewed, and downloading it is not allowed.",
            code="nas_preview_unavailable",
        )
    target = await target_for(session, usable.connection)
    try:
        entry = await get_backend().stat(target, path)
    except NasError as exc:
        raise nas_error(exc) from exc
    if entry.is_dir:
        raise BadRequestError("That item is a folder, not a file.", code="nas_is_a_directory")
    inline = not download and previewable
    return target, entry, inline
