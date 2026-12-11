"""Service layer for collaborative editing status, discard, and co-author attribution."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadRequestError, PermissionDeniedError
from app.models.collab import PageCollabState
from app.models.page import WikiPage
from app.models.space import Space, SpaceStatus
from app.models.user import User
from app.modules.collab.room import collab_hub
from app.modules.spaces.service import SpaceService
from app.schemas.collab import (
    CollabContributorRead,
    CollabDiscardResult,
    CollabStatusRead,
)
from app.services.site_settings import SiteSettingsService


class CollabService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.spaces = SpaceService(session)

    async def _require_editable_page(self, space: Space, page: WikiPage, user: User) -> None:
        if space.status is not SpaceStatus.active:
            raise BadRequestError("Collaborative editing is only available in active spaces.")
        if not await self.spaces.permissions.can_edit_page(page, user):
            raise PermissionDeniedError("You do not have edit access to this page.")

    async def _resolve_contributors(self, contributor_ids: set[str]) -> list[CollabContributorRead]:
        uuids: list[uuid.UUID] = []
        for raw in contributor_ids:
            try:
                uuids.append(uuid.UUID(str(raw)))
            except ValueError:
                continue
        if not uuids:
            return []
        users = list(
            await self.session.scalars(
                select(User).where(User.id.in_(uuids), User.is_active.is_(True))
            )
        )
        users.sort(key=lambda u: ((u.full_name or u.username).lower(), u.username.lower()))
        return [
            CollabContributorRead(
                user_id=u.id,
                username=u.username,
                full_name=(u.full_name or "").strip() or u.username,
                avatar_url=u.avatar_url,
            )
            for u in users
        ]

    async def get_status(self, space: Space, page: WikiPage, user: User) -> CollabStatusRead:
        await self._require_editable_page(space, page, user)
        effective = await SiteSettingsService(self.session).get_effective()
        enabled = bool(effective.collab_enabled)

        row = await self.session.scalar(
            select(PageCollabState).where(PageCollabState.page_id == page.id)
        )
        room = collab_hub.rooms.get(page.id)

        has_unpublished = bool(row.has_unpublished_changes) if row else False
        contributor_ids: set[str] = set(row.contributor_ids or []) if row else set()
        updated_at: datetime | None = row.updated_at if row else None
        base_updated_at: datetime | None = row.base_updated_at if row else page.updated_at
        active_editors = 0

        if room is not None and room.loaded:
            has_unpublished = has_unpublished or room.has_unpublished_changes
            contributor_ids |= set(room.contributor_ids)
            if room.updated_at is not None and (
                updated_at is None or room.updated_at > updated_at
            ):
                updated_at = room.updated_at
            if room.base_updated_at is not None:
                base_updated_at = room.base_updated_at
            active_editors = room.editors_count()

        contributors = await self._resolve_contributors(contributor_ids) if has_unpublished else []
        return CollabStatusRead(
            enabled=enabled,
            has_unpublished_changes=has_unpublished,
            active_editors_count=active_editors,
            contributors=contributors,
            updated_at=updated_at,
            base_updated_at=base_updated_at,
        )

    async def discard_shared_draft(
        self, space: Space, page: WikiPage, user: User
    ) -> CollabDiscardResult:
        await self._require_editable_page(space, page, user)
        actor_name = (user.full_name or "").strip() or user.username
        notified = await collab_hub.reset_room(
            page.id,
            reason="discarded",
            actor_id=user.id,
            actor_name=actor_name,
            session=self.session,
        )
        return CollabDiscardResult(reset=True, active_editors_notified=notified)

    async def collect_co_authors_for_publish(
        self, page: WikiPage, publisher: User
    ) -> list[dict[str, Any]]:
        """Collect all contributors who edited the shared draft except ``publisher``."""
        contributor_ids: set[str] = set(collab_hub.active_contributors(page.id))
        row = await self.session.scalar(
            select(PageCollabState).where(PageCollabState.page_id == page.id)
        )
        if row is not None:
            contributor_ids.update(str(cid) for cid in (row.contributor_ids or []))
        contributor_ids.discard(str(publisher.id))
        contributors = await self._resolve_contributors(contributor_ids)
        return [
            {
                "user_id": str(item.user_id),
                "username": item.username,
                "full_name": item.full_name,
            }
            for item in contributors
        ]
