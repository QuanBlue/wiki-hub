"""Data access for wiki pages."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import Select, and_, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.soft_delete import INCLUDE_DELETED
from app.models.page import PageLike, WikiPage
from app.models.space import Space


class PageRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    def _space_query(self, space_id: uuid.UUID) -> Select[tuple[WikiPage]]:
        return select(WikiPage).where(WikiPage.space_id == space_id)

    async def get(self, page_id: uuid.UUID) -> WikiPage | None:
        page = await self.session.get(WikiPage, page_id)
        # `get` can answer from the identity map without a query, past the Trash filter.
        return page if page is not None and page.deleted_at is None else None

    async def get_by_slug(self, space_id: uuid.UUID, slug: str) -> WikiPage | None:
        stmt = self._space_query(space_id).where(func.lower(WikiPage.slug) == slug.strip().lower())
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def slug_exists(self, space_id: uuid.UUID, slug: str) -> bool:
        # A page in the Trash still holds its slug: it gets it back when restored.
        stmt = (
            select(WikiPage.id)
            .where(WikiPage.space_id == space_id, func.lower(WikiPage.slug) == slug.strip().lower())
            .execution_options(**INCLUDE_DELETED)
        )
        return (await self.session.execute(stmt)).first() is not None

    async def get_trashed(self, space_id: uuid.UUID, page_id: uuid.UUID) -> WikiPage | None:
        stmt = (
            select(WikiPage)
            .where(
                WikiPage.id == page_id,
                WikiPage.space_id == space_id,
                WikiPage.deleted_at.is_not(None),
            )
            .options(selectinload(WikiPage.deleted_by))
            .execution_options(**INCLUDE_DELETED)
        )
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def list_children_with_trash(self, parent_id: uuid.UUID) -> Sequence[WikiPage]:
        stmt = (
            select(WikiPage)
            .where(WikiPage.parent_id == parent_id)
            .execution_options(**INCLUDE_DELETED)
        )
        return (await self.session.execute(stmt)).scalars().unique().all()

    async def list_trashed(self, space_id: uuid.UUID) -> Sequence[WikiPage]:
        stmt = (
            select(WikiPage)
            .where(WikiPage.space_id == space_id, WikiPage.deleted_at.is_not(None))
            .options(selectinload(WikiPage.deleted_by))
            .order_by(WikiPage.deleted_at.desc(), WikiPage.id.desc())
            .execution_options(**INCLUDE_DELETED)
        )
        return (await self.session.execute(stmt)).scalars().unique().all()

    async def list_trashed_before(self, cutoff: datetime) -> Sequence[WikiPage]:
        stmt = (
            select(WikiPage)
            .where(WikiPage.deleted_at.is_not(None), WikiPage.deleted_at < cutoff)
            .execution_options(**INCLUDE_DELETED)
        )
        return (await self.session.execute(stmt)).scalars().unique().all()

    async def list_for_space(
        self, space_id: uuid.UUID, *, limit: int = 10000, offset: int = 0
    ) -> Sequence[WikiPage]:
        stmt = (
            self._space_query(space_id)
            .order_by(WikiPage.title.asc(), WikiPage.created_at.asc())
            .limit(limit)
            .offset(offset)
        )
        return (await self.session.execute(stmt)).scalars().unique().all()

    async def list_all_for_space(self, space_id: uuid.UUID) -> Sequence[WikiPage]:
        stmt = self._space_query(space_id).order_by(WikiPage.title.asc(), WikiPage.created_at.asc())
        return (await self.session.execute(stmt)).scalars().unique().all()

    def add(self, page: WikiPage) -> WikiPage:
        self.session.add(page)
        return page

    async def list_children(self, page_id: uuid.UUID) -> Sequence[WikiPage]:
        stmt = select(WikiPage).where(WikiPage.parent_id == page_id)
        return (await self.session.execute(stmt)).scalars().unique().all()

    async def delete(self, page: WikiPage) -> None:
        await self.session.delete(page)

    async def like_count(self, page_id: uuid.UUID) -> int:
        stmt = select(func.count()).select_from(PageLike).where(PageLike.page_id == page_id)
        return int((await self.session.execute(stmt)).scalar_one())

    async def is_liked(self, page_id: uuid.UUID, user_id: uuid.UUID) -> bool:
        return (
            await self.session.get(PageLike, {"page_id": page_id, "user_id": user_id}) is not None
        )

    async def set_like(self, page_id: uuid.UUID, user_id: uuid.UUID, liked: bool) -> None:
        existing = await self.session.get(PageLike, {"page_id": page_id, "user_id": user_id})
        if liked and existing is None:
            self.session.add(PageLike(page_id=page_id, user_id=user_id))
        elif not liked and existing is not None:
            await self.session.execute(
                delete(PageLike).where(PageLike.page_id == page_id, PageLike.user_id == user_id)
            )

    async def list_recent_pages(self, *, limit: int = 50) -> Sequence[WikiPage]:
        stmt = (
            select(WikiPage)
            .join(WikiPage.space)
            .where(Space.status != "archived")
            .options(
                selectinload(WikiPage.space),
                selectinload(WikiPage.created_by),
                selectinload(WikiPage.updated_by),
            )
            .order_by(WikiPage.updated_at.desc())
            .limit(limit)
        )
        return (await self.session.execute(stmt)).scalars().unique().all()

    async def list_updated_by(
        self,
        user_id: uuid.UUID,
        *,
        limit: int,
        before_updated_at: datetime | None = None,
        before_id: uuid.UUID | None = None,
    ) -> Sequence[WikiPage]:
        """List a member's page updates in a stable newest-first order."""
        stmt = (
            select(WikiPage)
            .join(WikiPage.space)
            .where(
                or_(
                    WikiPage.updated_by_id == user_id,
                    and_(WikiPage.created_by_id == user_id, WikiPage.updated_by_id.is_(None)),
                ),
                Space.status != "archived",
            )
            .options(
                selectinload(WikiPage.space),
                selectinload(WikiPage.created_by),
                selectinload(WikiPage.updated_by),
            )
            .order_by(WikiPage.updated_at.desc(), WikiPage.id.desc())
            .limit(limit)
        )
        if before_updated_at is not None and before_id is not None:
            stmt = stmt.where(
                or_(
                    WikiPage.updated_at < before_updated_at,
                    and_(
                        WikiPage.updated_at == before_updated_at,
                        WikiPage.id < before_id,
                    ),
                )
            )
        return (await self.session.execute(stmt)).scalars().unique().all()
