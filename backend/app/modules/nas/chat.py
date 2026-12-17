"""NAS share cards in Messenger.

A chat message can carry ``nas_share_grant_id``: the grant that let the
conversation (or, for a direct message sent by the Share dialog, the person)
in. The card each reader sees is computed for *that reader*: their own
permission, or a closed card once the share was revoked, expired or the owner
went offline. Only the owner may post or forward a NAS card - recipients cannot
reshare.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadRequestError, NotFoundError
from app.models.message import ChatMessage
from app.models.nas import NasSharedItem, NasShareGrant
from app.models.user import User
from app.modules.nas.content import guess_content_type
from app.modules.nas.sharing import NasAccessResolver, display_name, is_active_grant
from app.schemas.message import ChatNasShareRead


async def _grant_and_item(
    session: AsyncSession, grant_id: uuid.UUID
) -> tuple[NasShareGrant, NasSharedItem]:
    grant = await session.get(NasShareGrant, grant_id)
    item = await session.get(NasSharedItem, grant.item_id) if grant is not None else None
    if grant is None or item is None:
        raise NotFoundError("Shared NAS item not found.")
    return grant, item


async def require_own_grant(session: AsyncSession, user: User, grant_id: uuid.UUID) -> None:
    grant, item = await _grant_and_item(session, grant_id)
    if item.owner_id != user.id or not is_active_grant(grant):
        raise NotFoundError("Shared NAS item not found.")


async def forwardable_grant(
    session: AsyncSession, user: User, grant_id: uuid.UUID
) -> NasShareGrant:
    grant, item = await _grant_and_item(session, grant_id)
    if item.owner_id != user.id:
        raise BadRequestError(
            "Only the person who shared this NAS item can forward it.",
            code="nas_forward_not_allowed",
        )
    if not is_active_grant(grant):
        raise BadRequestError(
            "This NAS share has ended, so it cannot be forwarded.", code="nas_share_ended"
        )
    return grant


async def copy_grant_to_conversation(
    session: AsyncSession, user: User, source: NasShareGrant, conversation_id: uuid.UUID
) -> uuid.UUID:
    """The owner forwarded a card: let the target conversation in on the same terms."""
    existing = (
        await session.scalars(
            select(NasShareGrant).where(
                NasShareGrant.item_id == source.item_id,
                NasShareGrant.conversation_id == conversation_id,
                NasShareGrant.revoked_at.is_(None),
            )
        )
    ).first()
    if existing is not None:
        existing.permission = source.permission
        existing.expires_at = source.expires_at
        return existing.id
    grant = NasShareGrant(
        id=uuid.uuid4(),
        item_id=source.item_id,
        kind="conversation",
        permission=source.permission,
        conversation_id=conversation_id,
        expires_at=source.expires_at,
        created_by_id=user.id,
    )
    session.add(grant)
    await session.flush()
    return grant.id


async def withdraw_message_grant(session: AsyncSession, user: User, msg: ChatMessage) -> None:
    """Unsending the card the owner posted into a chat also ends that chat's access."""
    assert msg.nas_share_grant_id is not None
    grant = await session.get(NasShareGrant, msg.nas_share_grant_id)
    if grant is None or grant.kind != "conversation" or grant.revoked_at is not None:
        return
    item = await session.get(NasSharedItem, grant.item_id)
    if item is None or item.owner_id != user.id:
        return
    others = (
        await session.scalars(
            select(ChatMessage.id).where(
                ChatMessage.nas_share_grant_id == grant.id,
                ChatMessage.id != msg.id,
                ChatMessage.deleted_at.is_(None),
            )
        )
    ).first()
    if others is None:
        from datetime import UTC, datetime

        grant.revoked_at = datetime.now(UTC)


async def nas_cards_for(
    session: AsyncSession, grant_ids: list[uuid.UUID], viewer: User
) -> dict[uuid.UUID, ChatNasShareRead]:
    if not grant_ids:
        return {}
    grants = {
        g.id: g
        for g in (
            await session.scalars(select(NasShareGrant).where(NasShareGrant.id.in_(set(grant_ids))))
        ).all()
    }
    items = {
        i.id: i
        for i in (
            await session.scalars(
                select(NasSharedItem).where(
                    NasSharedItem.id.in_({g.item_id for g in grants.values()})
                )
            )
        ).all()
    }
    resolver = NasAccessResolver(session)
    permissions: dict[uuid.UUID, str | None] = {}
    usable_owner: dict[uuid.UUID, User | None] = {}
    cards: dict[uuid.UUID, ChatNasShareRead] = {}
    for grant_id in set(grant_ids):
        grant = grants.get(grant_id)
        item = items.get(grant.item_id) if grant is not None else None
        if grant is None or item is None:
            cards[grant_id] = ChatNasShareRead(
                grant_id=grant_id, accessible=False, state="unavailable"
            )
            continue
        if item.id not in usable_owner:
            try:
                usable_owner[item.id] = (await resolver.usable(item)).owner
            except NotFoundError:
                usable_owner[item.id] = None
        if item.id not in permissions:
            permissions[item.id] = (await resolver.permission(item, viewer))[0]
        owner = usable_owner[item.id]
        permission = permissions[item.id]
        if owner is None or permission is None:
            state = (
                "revoked"
                if grant.revoked_at is not None
                else "expired"
                if not is_active_grant(grant)
                else "unavailable"
            )
            cards[grant_id] = ChatNasShareRead(
                grant_id=grant_id, item_id=item.id, accessible=False, state=state
            )
            continue
        cards[grant_id] = ChatNasShareRead(
            grant_id=grant_id,
            item_id=item.id,
            accessible=True,
            name=item.name,
            is_dir=item.is_dir,
            size_bytes=None if item.is_dir else item.size_bytes,
            content_type=None if item.is_dir else guess_content_type(item.name),
            owner_name=display_name(owner),
            permission=permission,
            expires_at=grant.expires_at,
            is_owner=owner.id == viewer.id,
        )
    return cards
