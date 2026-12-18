"""Each member's search history, with what every search found.

A search is recorded when it was meant - Enter pressed, a result opened, the search page
submitted - not on every keystroke; the client says when. The same search (query and
options) is kept once: running it again moves it to the top and refreshes its results.
Only the newest ``KEEP`` unpinned searches are kept; pinned ones stay until unpinned.

The results are a snapshot the client sends with the search it showed: they are the
member's own and are only ever shown back to them. Whether they may still open each page
and space is checked again whenever an entry is read, so a page they have since lost
access to (or that was deleted) drops out of the snapshot.
"""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import UTC, datetime
from typing import Any

import sqlalchemy as sa
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.models.page import WikiPage
from app.models.permission import Permission
from app.models.search_history import SearchHistoryEntry
from app.models.space import Space, SpaceStatus
from app.models.user import User
from app.modules.permissions.service import PermissionService

#: Unpinned searches kept per member.
KEEP = 100


def signature(
    query: str, mode: str, case_sensitive: bool, whole_word: bool, space_key: str | None
) -> str:
    """One key per distinct search: a smart search ignores capitals and spacing, as it does."""
    text = query.strip()
    if mode == "smart":
        text = " ".join(text.lower().split())
    # The options only change an exact or regex search.
    options = (case_sensitive, whole_word) if mode != "smart" else (False, False)
    raw = json.dumps([text, mode, *options, (space_key or "").lower()], ensure_ascii=False)
    return hashlib.sha256(raw.encode()).hexdigest()


class SearchHistoryService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def record(
        self,
        user: User,
        *,
        query: str,
        mode: str,
        case_sensitive: bool,
        whole_word: bool,
        space_key: str | None,
        results: dict[str, Any],
        has_more: bool,
    ) -> SearchHistoryEntry:
        """Keep this search (or refresh the same one), then forget the oldest unpinned ones."""
        if mode == "smart":
            case_sensitive = whole_word = False
        key = signature(query, mode, case_sensitive, whole_word, space_key)
        count = sum(len(results.get(kind) or []) for kind in ("pages", "spaces", "users"))
        now = datetime.now(UTC)
        values = {
            "query": query.strip(),
            "mode": mode,
            "case_sensitive": case_sensitive,
            "whole_word": whole_word,
            "space_key": space_key or None,
            "result_count": count,
            "has_more": has_more,
            "results": results,
            "searched_at": now,
            "updated_at": now,
        }
        statement = (
            insert(SearchHistoryEntry)
            .values(id=uuid.uuid4(), user_id=user.id, signature=key, run_count=1, **values)
            .on_conflict_do_update(
                constraint="uq_search_history_user_signature",
                set_={**values, "run_count": SearchHistoryEntry.run_count + 1},
            )
            .returning(SearchHistoryEntry.id)
        )
        entry_id = (await self.session.execute(statement)).scalar_one()
        await self._prune(user)
        entry = await self.session.get(SearchHistoryEntry, entry_id, populate_existing=True)
        assert entry is not None
        return entry

    async def _prune(self, user: User) -> None:
        keep = (
            select(SearchHistoryEntry.id)
            .where(SearchHistoryEntry.user_id == user.id, SearchHistoryEntry.pinned.is_(False))
            .order_by(SearchHistoryEntry.searched_at.desc(), SearchHistoryEntry.id)
            .limit(KEEP)
        )
        await self.session.execute(
            delete(SearchHistoryEntry).where(
                SearchHistoryEntry.user_id == user.id,
                SearchHistoryEntry.pinned.is_(False),
                SearchHistoryEntry.id.not_in(keep.scalar_subquery()),
            )
        )

    async def entries(
        self, user: User, *, limit: int = 50, query: str | None = None, pinned: bool | None = None
    ) -> tuple[list[SearchHistoryEntry], int]:
        """The member's searches - pinned first, then the latest - and how many there are."""
        where = [SearchHistoryEntry.user_id == user.id]
        if query and query.strip():
            needle = query.strip().lower()
            escaped = needle.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            where.append(func.lower(SearchHistoryEntry.query).like(f"%{escaped}%", escape="\\"))
        if pinned is not None:
            where.append(SearchHistoryEntry.pinned.is_(pinned))
        total = (
            await self.session.execute(
                select(func.count()).select_from(SearchHistoryEntry).where(*where)
            )
        ).scalar_one()
        rows = (
            (
                await self.session.execute(
                    select(SearchHistoryEntry)
                    .where(*where)
                    .order_by(
                        SearchHistoryEntry.pinned.desc(),
                        SearchHistoryEntry.searched_at.desc(),
                        SearchHistoryEntry.id,
                    )
                    .limit(limit)
                )
            )
            .scalars()
            .all()
        )
        return list(rows), int(total)

    async def get(self, user: User, entry_id: uuid.UUID) -> SearchHistoryEntry:
        entry = await self.session.get(SearchHistoryEntry, entry_id)
        if entry is None or entry.user_id != user.id:
            raise NotFoundError("Search not found.", code="search_history_not_found")
        return entry

    async def visible_results(
        self, user: User, entry: SearchHistoryEntry
    ) -> tuple[dict[str, Any], int]:
        """The entry's snapshot less what ``user`` may no longer open, and how much that was."""
        snapshot = entry.results or {}
        pages = [p for p in snapshot.get("pages") or [] if isinstance(p, dict)]
        spaces = [s for s in snapshot.get("spaces") or [] if isinstance(s, dict)]
        permissions = PermissionService(self.session)

        page_ids = {_uuid(p.get("id")) for p in pages} - {None}
        loaded = (
            {
                page.id: page
                for page in (
                    await self.session.execute(
                        select(WikiPage)
                        .join(Space, WikiPage.space_id == Space.id)
                        .where(WikiPage.id.in_(page_ids), Space.status == SpaceStatus.active)
                    )
                )
                .scalars()
                .all()
            }
            if page_ids
            else {}
        )
        kept_pages: list[dict[str, Any]] = []
        for item in pages:
            page = loaded.get(_uuid(item.get("id")))  # type: ignore[arg-type]
            if page is not None and await permissions.can_view_page(page, user):
                # The page may have moved or been renamed since: link to where it is now.
                kept_pages.append({**item, "slug": page.slug})

        space_ids = {_uuid(s.get("id")) for s in spaces} - {None}
        live_spaces = (
            {
                space.id: space
                for space in (
                    await self.session.execute(
                        select(Space).where(
                            Space.id.in_(space_ids), Space.status == SpaceStatus.active
                        )
                    )
                )
                .scalars()
                .all()
            }
            if space_ids
            else {}
        )
        kept_spaces: list[dict[str, Any]] = []
        for item in spaces:
            space = live_spaces.get(_uuid(item.get("id")))  # type: ignore[arg-type]
            if space is not None and Permission.view in await permissions.effective_permissions(
                space, user
            ):
                kept_spaces.append({**item, "key": space.key})

        hidden = (len(pages) - len(kept_pages)) + (len(spaces) - len(kept_spaces))
        return {**snapshot, "pages": kept_pages, "spaces": kept_spaces}, hidden

    async def set_pinned(self, user: User, entry_id: uuid.UUID, pinned: bool) -> SearchHistoryEntry:
        entry = await self.get(user, entry_id)
        entry.pinned = pinned
        await self.session.flush()
        if not pinned:
            await self._prune(user)
        return entry

    async def delete(self, user: User, entry_id: uuid.UUID) -> None:
        entry = await self.get(user, entry_id)
        await self.session.delete(entry)
        await self.session.flush()

    async def clear(self, user: User, *, include_pinned: bool = False) -> int:
        """Forget the member's searches (the pinned ones too only when asked); how many went."""
        where: list[sa.ColumnElement[bool]] = [SearchHistoryEntry.user_id == user.id]
        if not include_pinned:
            where.append(SearchHistoryEntry.pinned.is_(False))
        result = await self.session.execute(delete(SearchHistoryEntry).where(*where))
        return int(getattr(result, "rowcount", 0) or 0)


def _uuid(value: object) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None
