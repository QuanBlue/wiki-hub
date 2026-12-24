"""Page business rules."""

from __future__ import annotations

import base64
import binascii
import difflib
import json
import re
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta

from bs4 import BeautifulSoup
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadRequestError, ConflictError, NotFoundError, PermissionDeniedError
from app.core.logging import get_logger
from app.models.draft import PageDraft
from app.models.page import INVALID_IMPORT_ACTOR_LABEL, PageLike, PageWatch, WikiPage
from app.models.permission import Permission
from app.models.revision import PageRevision
from app.models.space import Space, SpaceStatus, SpaceWatch
from app.models.user import User
from app.modules.collab.room import collab_hub
from app.modules.collab.service import CollabService
from app.modules.notifications.service import notify
from app.modules.presence.service import PresenceService
from app.modules.spaces.service import SpaceService
from app.repositories.draft import PageDraftRepository
from app.repositories.page import PageRepository
from app.repositories.revision import PageRevisionRepository
from app.schemas.draft import PageDraftRead, PageDraftUpsert
from app.schemas.page import (
    LikerRead,
    PageCreate,
    PageLikeRead,
    PageMove,
    PageProperties,
    PagePropertiesOwner,
    PagePropertiesRead,
    PageRead,
    PageRecentItem,
    PageRestoreResult,
    PageTrashResult,
    PageUpdate,
    PageWatchRead,
    PageWatchUpdate,
    TrashedPageDetail,
    TrashedPageRead,
    TrashListRead,
)
from app.schemas.revision import (
    PageRevisionDiffChunk,
    PageRevisionDiffLine,
    PageRevisionDiffRead,
    PageRevisionDiffSegment,
    PageRevisionRead,
    RevisionAuthorRead,
)
from app.services.site_settings import SiteSettingsService

logger = get_logger(__name__)


SLUG_CHARS = re.compile(r"[^a-z0-9]+")


def _display_actor_label(label: str | None) -> str | None:
    """Hide the "Confluence author couldn't be resolved" sentinel from API output."""
    return None if label == INVALID_IMPORT_ACTOR_LABEL else label


#: Ceilings for comparing two versions; see ``PageService.calculate_diff``.
MAX_DIFF_LINES = 5_000
MAX_DIFF_LINE_CHARS = 8_000
MAX_DIFF_CHARS = 400_000


class PageService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.pages = PageRepository(session)
        self.spaces = SpaceService(session)
        self.revisions = PageRevisionRepository(session)
        self.drafts = PageDraftRepository(session)

    async def require_editor(self, space: Space, user: User) -> None:
        await self.spaces.require_add(space, user)

    async def require_page_editor(self, page: WikiPage, user: User) -> None:
        if not await self.spaces.permissions.can_edit_page(page, user):
            raise PermissionDeniedError("You do not have edit access to this page.")

    async def require_page_move(self, space: Space, page: WikiPage, user: User) -> None:
        """Moving is its own grant, layered on top of ordinary Edit - having
        Add/Edit on a page no longer implies you may relocate it."""
        await self.require_page_editor(page, user)
        await self.spaces.permissions.require(space, user, Permission.move)

    async def require_page_view(self, page: WikiPage, user: User) -> None:
        if not await self.spaces.permissions.can_view_page(page, user):
            raise PermissionDeniedError("You do not have access to this page.")

    @staticmethod
    def _parse_properties(raw: dict | None) -> PagePropertiesRead:
        if not raw or not isinstance(raw, dict):
            return PagePropertiesRead()
        try:
            return PagePropertiesRead.model_validate(raw)
        except Exception:
            return PagePropertiesRead()

    @staticmethod
    def _dump_properties(props: PageProperties | None) -> dict:
        if props is None:
            return {}
        data = props.model_dump(mode="json")
        # Keep stored JSON compact: drop empty defaults so empty properties == {}
        cleaned: dict = {}
        if data.get("status"):
            cleaned["status"] = data["status"]
        if data.get("owner_id"):
            cleaned["owner_id"] = data["owner_id"]
        if data.get("custom"):
            cleaned["custom"] = data["custom"]
        return cleaned

    @staticmethod
    def _extract_page_mentions(content: str, content_format: str) -> set[str]:
        """Extract usernames from inline `<span data-type="userMention" data-username="...">`."""
        if not content or content_format != "html" or "userMention" not in content:
            return set()
        soup = BeautifulSoup(content, "html.parser")
        names: set[str] = set()
        for el in soup.select('span[data-type="userMention"][data-username]'):
            username = str(el.get("data-username") or "").strip().lower()
            if username:
                names.add(username)
        return names

    async def _notify_page_mentions(
        self,
        space: Space,
        page: WikiPage,
        actor: User,
        previous_content: str,
        previous_format: str,
    ) -> None:
        after = self._extract_page_mentions(page.content, page.content_format)
        if not after:
            return
        before = self._extract_page_mentions(previous_content, previous_format)
        newly_mentioned = sorted(after - before)
        if not newly_mentioned:
            return
        users = list(
            await self.session.scalars(
                select(User).where(
                    func.lower(User.username).in_(newly_mentioned),
                    User.is_active.is_(True),
                )
            )
        )
        link = f"/spaces/{space.key}/pages/{page.slug}"
        params = {"title": page.title, "space": space.name or space.key}
        for recipient in users:
            if recipient.id == actor.id:
                continue
            if await self.spaces.permissions.can_view_page(page, recipient):
                await notify(
                    self.session,
                    recipient.id,
                    kind="page_mention",
                    params=params,
                    link=link,
                    actor=actor,
                )

    def to_read(
        self, page: WikiPage, owner_map: dict[uuid.UUID, User] | None = None
    ) -> PageRead:
        props = self._parse_properties(getattr(page, "properties", None))
        if props.owner_id is not None and owner_map is not None:
            owner_user = owner_map.get(props.owner_id)
            if owner_user is not None:
                props.owner = PagePropertiesOwner(
                    id=owner_user.id,
                    username=owner_user.username,
                    full_name=owner_user.full_name,
                    avatar_url=owner_user.avatar_url,
                )
        return PageRead(
            id=page.id,
            space_id=page.space_id,
            parent_id=page.parent_id,
            title=page.title,
            slug=page.slug,
            content=page.content,
            content_format=page.content_format,
            created_at=page.created_at,
            updated_at=page.updated_at,
            created_by_username=_display_actor_label(page.created_by_label)
            or (page.created_by.username if page.created_by else None),
            updated_by_username=_display_actor_label(page.updated_by_label)
            or (page.updated_by.username if page.updated_by else None),
            properties=props,
        )

    async def to_read_for_user(
        self,
        page: WikiPage,
        user: User,
        owner_map: dict[uuid.UUID, User] | None = None,
    ) -> PageRead:
        if owner_map is None:
            props_raw = self._parse_properties(getattr(page, "properties", None))
            if props_raw.owner_id is not None:
                owner_user = await self.session.get(User, props_raw.owner_id)
                owner_map = {owner_user.id: owner_user} if owner_user is not None else {}
        result = self.to_read(page, owner_map=owner_map)
        result.can_edit = await self.spaces.permissions.can_edit_page(page, user)
        space = await self.session.get(Space, page.space_id)
        space_permissions = (
            await self.spaces.permissions.effective_permissions(space, user)
            if space is not None
            else set()
        )
        result.can_export = (
            await self.spaces.permissions.can_view_page(page, user)
            and Permission.export in space_permissions
        )
        result.can_move = result.can_edit and Permission.move in space_permissions
        # Mirrors the gate `delete()` itself enforces below - Delete permits
        # removing any page, Delete Own only the ones this user authored.
        result.can_delete = Permission.delete in space_permissions or (
            Permission.delete_own in space_permissions and page.created_by_id == user.id
        )
        result.is_restricted = await self.spaces.permissions.page_view_is_restricted(page)
        result.own_restricted = bool(getattr(page, "view_restricted", False))
        result.inherit_restrictions = bool(getattr(page, "inherit_restrictions", True))
        ancestor = await self.spaces.permissions.nearest_restricting_ancestor(page)
        if ancestor is not None:
            result.restricted_ancestor_title = ancestor.title
            result.restricted_ancestor_slug = ancestor.slug
            # The ancestor may only carry blocks or an Edit list; this asks
            # whether one is actually in Restricted (view) mode.
            parent = await self.session.get(WikiPage, page.parent_id)
            result.inherits_view_restriction = (
                parent is not None
                and await self.spaces.permissions.page_view_is_restricted(parent)
            )

        watch = await self.session.scalar(
            select(PageWatch).where(
                PageWatch.page_id == page.id,
                PageWatch.user_id == user.id,
            )
        )
        if watch is not None:
            result.is_watched = True
            result.watch_descendants = watch.include_descendants

        return result

    async def get_watch(self, page: WikiPage, user: User) -> PageWatchRead:
        await self.require_page_view(page, user)
        watch = await self.session.scalar(
            select(PageWatch).where(
                PageWatch.page_id == page.id,
                PageWatch.user_id == user.id,
            )
        )
        if watch is None:
            return PageWatchRead(watching=False, include_descendants=False)
        return PageWatchRead(watching=True, include_descendants=watch.include_descendants)

    async def set_watch(
        self, page: WikiPage, user: User, payload: PageWatchUpdate
    ) -> PageWatchRead:
        await self.require_page_view(page, user)
        watch = await self.session.scalar(
            select(PageWatch).where(
                PageWatch.page_id == page.id,
                PageWatch.user_id == user.id,
            )
        )
        if not payload.watching:
            if watch is not None:
                await self.session.delete(watch)
                await self.session.flush()
            return PageWatchRead(watching=False, include_descendants=False)

        if watch is None:
            watch = PageWatch(
                page_id=page.id,
                user_id=user.id,
                include_descendants=payload.include_descendants,
            )
            self.session.add(watch)
        else:
            watch.include_descendants = payload.include_descendants
        await self.session.flush()
        return PageWatchRead(watching=True, include_descendants=watch.include_descendants)

    async def _ancestor_ids(self, page: WikiPage) -> list[uuid.UUID]:
        ancestors: list[uuid.UUID] = []
        current_parent_id = page.parent_id
        depth = 0
        while current_parent_id and depth < 50:
            ancestors.append(current_parent_id)
            parent = await self.session.get(WikiPage, current_parent_id)
            current_parent_id = parent.parent_id if parent else None
            depth += 1
        return ancestors

    async def _notify_watchers(
        self, space: Space, page: WikiPage, actor: User, is_create: bool = False
    ) -> None:
        direct_watcher_ids = set(
            await self.session.scalars(
                select(PageWatch.user_id).where(PageWatch.page_id == page.id)
            )
        )

        ancestor_ids = await self._ancestor_ids(page)
        branch_watcher_ids: set[uuid.UUID] = set()
        if ancestor_ids:
            branch_watcher_ids = set(
                await self.session.scalars(
                    select(PageWatch.user_id).where(
                        PageWatch.page_id.in_(ancestor_ids),
                        PageWatch.include_descendants.is_(True),
                    )
                )
            )

        space_watcher_ids = set(
            await self.session.scalars(
                select(SpaceWatch.user_id).where(SpaceWatch.space_id == space.id)
            )
        )

        all_recipient_ids = (direct_watcher_ids | branch_watcher_ids | space_watcher_ids)
        all_recipient_ids.discard(actor.id)
        if not all_recipient_ids:
            return

        recipients = list(
            await self.session.scalars(
                select(User).where(User.id.in_(all_recipient_ids), User.is_active.is_(True))
            )
        )

        kind = "page_created" if is_create else "page_updated"
        link = f"/spaces/{space.key}/pages/{page.slug}"
        params = {
            "title": page.title,
            "space": space.name or space.key,
        }

        for recipient in recipients:
            if await self.spaces.permissions.can_view_page(page, recipient):
                await notify(
                    self.session,
                    recipient.id,
                    kind=kind,
                    params=params,
                    link=link,
                    actor=actor,
                )


    def to_read_many(self, pages: Sequence[WikiPage]) -> list[PageRead]:
        return [self.to_read(page) for page in pages]

    async def _load_owner_map(self, pages: Sequence[WikiPage]) -> dict[uuid.UUID, User]:
        owner_ids: set[uuid.UUID] = set()
        for page in pages:
            props = self._parse_properties(getattr(page, "properties", None))
            if props.owner_id is not None:
                owner_ids.add(props.owner_id)
        if not owner_ids:
            return {}
        users = list(await self.session.scalars(select(User).where(User.id.in_(owner_ids))))
        return {u.id: u for u in users}

    async def list_for_space(
        self, space: Space, user: User | None = None, *, limit: int = 10000, offset: int = 0
    ) -> list[PageRead]:
        pages = await self.pages.list_for_space(space.id, limit=limit, offset=offset)
        owner_map = await self._load_owner_map(pages)
        if user is None:
            return [self.to_read(page, owner_map=owner_map) for page in pages]
        visible = [
            page for page in pages if await self.spaces.permissions.can_view_page(page, user)
        ]
        return [await self.to_read_for_user(page, user, owner_map=owner_map) for page in visible]

    async def get_by_slug(self, space: Space, slug: str) -> WikiPage:
        page = await self.pages.get_by_slug(space.id, slug)
        if page is None:
            raise NotFoundError("Page not found.")
        return page

    async def like_status(self, page: WikiPage, user: User) -> PageLikeRead:
        return PageLikeRead(
            liked_by_me=await self.pages.is_liked(page.id, user.id),
            like_count=await self.pages.like_count(page.id),
        )

    async def likers(self, page: WikiPage) -> list[LikerRead]:
        """Everyone who liked the page, by name - likes carry no timestamp."""
        users = (
            await self.session.scalars(
                select(User)
                .join(PageLike, PageLike.user_id == User.id)
                .where(PageLike.page_id == page.id)
                .order_by(func.lower(User.full_name), func.lower(User.username))
            )
        ).all()
        return [
            LikerRead(
                id=user.id, username=user.username, full_name=user.full_name,
                avatar_url=user.avatar_url,
            )
            for user in users
        ]

    async def set_like(self, page: WikiPage, user: User, liked: bool) -> PageLikeRead:
        await self.pages.set_like(page.id, user.id, liked)
        await self.session.flush()
        return await self.like_status(page, user)

    async def snapshot_revision(
        self,
        page: WikiPage,
        author: User | None,
        summary: str | None = None,
        co_authors: list[dict[str, object]] | None = None,
    ) -> PageRevision:
        max_version = await self.revisions.get_max_version(page.id)
        rev = PageRevision(
            page_id=page.id,
            version=max_version + 1,
            title=page.title,
            content=page.content,
            content_format=page.content_format,
            created_by_id=author.id if author else None,
            change_summary=summary,
            co_authors=list(co_authors or []),
        )
        self.revisions.add(rev)
        await self.session.flush()
        return rev

    async def create(self, space: Space, payload: PageCreate, creator: User) -> WikiPage:
        await self.require_editor(space, creator)
        title = payload.title.strip()
        if payload.parent_id is not None:
            parent = await self.pages.get(payload.parent_id)
            if parent is None or parent.space_id != space.id:
                raise NotFoundError("Parent page not found.")
            # Space-wide Add doesn't bypass a restricted parent's own View
            # allow-list - without this, anyone with Add could nest a page
            # under a parent they can't see, and the new child, inheriting
            # that same restriction, would come out invisible to its own
            # creator.
            if not await self.spaces.permissions.can_view_page(parent, creator):
                raise NotFoundError("Parent page not found.")
        slug = await self.unique_slug(space, title)
        content = payload.content.strip()
        content_format = payload.content_format
        if payload.template_id and not content:
            from app.modules.templates.service import PageTemplateService

            content, content_format = await PageTemplateService(
                self.session
            ).resolve_for_page_creation(
                payload.template_id, creator, lang=payload.template_lang
            )
        page = WikiPage(
            space_id=space.id,
            parent_id=payload.parent_id,
            title=title,
            slug=slug,
            content=content,
            content_format=content_format,
            properties=self._dump_properties(payload.properties),
            created_by_id=creator.id,
            updated_by_id=creator.id,
        )
        self.pages.add(page)
        await self.session.flush()
        await self.session.refresh(page)
        await self.snapshot_revision(page, creator, "Initial page creation")
        await self._notify_watchers(space, page, creator, is_create=True)
        await self._notify_page_mentions(space, page, creator, "", "html")
        logger.info("page_created", space_key=space.key, slug=page.slug, by=creator.username)
        return page

    async def update(
        self, space: Space, page: WikiPage, payload: PageUpdate, user: User
    ) -> WikiPage:
        await self.require_page_editor(page, user)
        if payload.base_updated_at is not None and not payload.force and not payload.from_collab:
            if page.updated_at is not None:
                delta = (page.updated_at - payload.base_updated_at).total_seconds()
                if delta > 1.0:
                    raise ConflictError(
                        "This page has been updated by someone else while you were editing.",
                        code="page_conflict",
                        details={
                            "current_updated_at": page.updated_at.isoformat(),
                            "base_updated_at": payload.base_updated_at.isoformat(),
                            "updated_by": (
                                page.updated_by.full_name or page.updated_by.username
                                if page.updated_by
                                else None
                            ),
                        },
                    )
        previous_content = page.content
        previous_format = page.content_format
        data = payload.model_dump(exclude_unset=True)
        if data.get("title") is not None:
            page.title = str(data["title"]).strip()
        if data.get("content") is not None:
            page.content = str(data["content"]).strip()
        if data.get("content_format") is not None:
            page.content_format = str(data["content_format"])
        if "properties" in data and payload.properties is not None:
            page.properties = self._dump_properties(payload.properties)
        page.updated_by_id = user.id
        await self.session.flush()
        await self.session.refresh(page)
        change_summary = str(data["change_summary"]).strip() if data.get("change_summary") else "Updated content"
        co_authors = (
            await CollabService(self.session).collect_co_authors_for_publish(page, user)
            if payload.from_collab
            else []
        )
        rev = (
            await self.snapshot_revision(page, user, change_summary, co_authors=co_authors)
            if co_authors
            else await self.snapshot_revision(page, user, change_summary)
        )
        draft = await self.drafts.get(page.id, user.id)
        if draft is not None:
            await self.drafts.delete(draft)
        actor_name = (user.full_name or "").strip() or user.username
        if payload.from_collab:
            await collab_hub.publish_room_published(
                page.id,
                actor_id=user.id,
                actor_name=actor_name,
                version=rev.version,
                updated_at=page.updated_at,
                title=page.title,
                session=self.session,
            )
        else:
            await collab_hub.reset_room(
                page.id,
                reason="updated_externally",
                actor_name=actor_name,
                session=self.session,
            )
        await self._notify_watchers(space, page, user, is_create=False)
        await self._notify_page_mentions(space, page, user, previous_content, previous_format)
        await PresenceService.broadcast_page_saved(
            page.id, user, page.updated_at, page.title
        )
        logger.info("page_updated", space_key=space.key, slug=page.slug, by=user.username)
        return page

    async def update_properties(
        self, space: Space, page: WikiPage, payload: PageProperties, user: User
    ) -> WikiPage:
        """Update shared page metadata without creating a full content revision."""
        await self.require_page_editor(page, user)
        if payload.owner_id is not None:
            owner = await self.session.get(User, payload.owner_id)
            if owner is None or not owner.is_active:
                raise BadRequestError("Selected owner does not exist or is inactive.")
        page.properties = self._dump_properties(payload)
        page.updated_by_id = user.id
        await self.session.flush()
        await self.session.refresh(page)
        logger.info(
            "page_properties_updated", space_key=space.key, slug=page.slug, by=user.username
        )
        return page

    async def get_draft(self, page: WikiPage, user: User) -> PageDraftRead | None:
        await self.require_page_editor(page, user)
        draft = await self.drafts.get(page.id, user.id)
        if draft is None:
            return None
        return PageDraftRead(
            id=draft.id,
            page_id=draft.page_id,
            content=draft.content,
            content_format=draft.content_format,
            edit_mode=draft.edit_mode,
            base_updated_at=draft.base_updated_at,
            updated_at=draft.updated_at,
            is_conflict=draft.base_updated_at != page.updated_at,
        )

    async def save_draft(
        self, page: WikiPage, user: User, payload: PageDraftUpsert
    ) -> PageDraftRead:
        await self.require_page_editor(page, user)
        draft = await self.drafts.get(page.id, user.id)
        if draft is None:
            draft = self.drafts.add(PageDraft(page_id=page.id, user_id=user.id))
        draft.content = payload.content
        draft.content_format = payload.content_format
        draft.edit_mode = payload.edit_mode
        draft.base_updated_at = payload.base_updated_at
        await self.session.flush()
        # Overwriting an existing draft is an UPDATE, and `updated_at`'s
        # `onupdate=func.now()` is computed by the database - SQLAlchemy
        # expires the attribute instead of fetching it back, so reading it
        # below would lazy-load outside the async context (MissingGreenlet,
        # a 500). Only the very first save - an INSERT, whose server
        # defaults come back via RETURNING - escaped it, which is why saving
        # a draft failed "sometimes": every save after the first one.
        await self.session.refresh(draft)
        return PageDraftRead(
            id=draft.id,
            page_id=draft.page_id,
            content=draft.content,
            content_format=draft.content_format,
            edit_mode=draft.edit_mode,
            base_updated_at=draft.base_updated_at,
            updated_at=draft.updated_at,
            is_conflict=draft.base_updated_at != page.updated_at,
        )

    async def discard_draft(self, page: WikiPage, user: User) -> None:
        await self.require_page_editor(page, user)
        draft = await self.drafts.get(page.id, user.id)
        if draft is not None:
            await self.drafts.delete(draft)

    async def list_revisions(self, page: WikiPage) -> list[PageRevisionRead]:
        revisions = await self.revisions.list_for_page(page.id)
        # If no revisions exist yet (e.g. legacy pages), snapshot version 1 dynamically
        if not revisions:
            first_rev = await self.snapshot_revision(page, page.created_by, "Initial version")
            revisions = [first_rev]

        items: list[PageRevisionRead] = []
        for r in revisions:
            author_user = r.created_by
            items.append(
                PageRevisionRead(
                    id=r.id,
                    page_id=r.page_id,
                    version=r.version,
                    title=r.title,
                    content=r.content,
                    content_format=r.content_format,
                    created_at=r.created_at,
                    change_summary=r.change_summary,
                    created_by_username=(
                        _display_actor_label(page.created_by_label)
                        or (author_user.username if author_user else None)
                    ),
                    created_by_full_name=author_user.full_name
                    if author_user and author_user.full_name
                    else (author_user.username if author_user else "System"),
                    co_authors=[
                        RevisionAuthorRead.model_validate(a)
                        for a in (getattr(r, "co_authors", None) or [])
                    ],
                )
            )
        return items

    async def get_revision(self, page: WikiPage, version: int) -> PageRevisionRead:
        rev = await self.revisions.get_by_version(page.id, version)
        if rev is None:
            # Check if this is version 1 for a legacy page
            all_revs = await self.list_revisions(page)
            for r in all_revs:
                if r.version == version:
                    return r
            raise NotFoundError(f"Revision version {version} not found.")

        author_user = rev.created_by
        return PageRevisionRead(
            id=rev.id,
            page_id=rev.page_id,
            version=rev.version,
            title=rev.title,
            content=rev.content,
            content_format=rev.content_format,
            created_at=rev.created_at,
            change_summary=rev.change_summary,
            created_by_username=(
                _display_actor_label(page.created_by_label)
                or (author_user.username if author_user else None)
            ),
            created_by_full_name=author_user.full_name
            if author_user and author_user.full_name
            else (author_user.username if author_user else "System"),
            co_authors=[
                RevisionAuthorRead.model_validate(a)
                for a in (getattr(rev, "co_authors", None) or [])
            ],
        )

    async def calculate_diff(
        self, page: WikiPage, from_version: int | None = None, to_version: int | None = None
    ) -> PageRevisionDiffRead:
        revisions = await self.list_revisions(page)
        if not revisions:
            raise NotFoundError("No revisions available for diff calculation.")

        # Default to_version is latest version, from_version is version prior or same
        latest_rev = revisions[0]
        target_to = to_version if to_version is not None else latest_rev.version
        target_from = (
            from_version
            if from_version is not None
            else (target_to - 1 if target_to > 1 else 0)
        )

        rev_to = next((r for r in revisions if r.version == target_to), None)
        if rev_to is None:
            rev_to = latest_rev

        def diff_lines(content: str, content_format: str) -> list[str]:
            if content_format != "html":
                return [line for line in content.splitlines() if line.strip()]

            soup = BeautifulSoup(content, "html.parser")
            block_tags = (
                "p",
                "h1",
                "h2",
                "h3",
                "h4",
                "h5",
                "h6",
                "li",
                "blockquote",
                "pre",
                "tr",
                "div",
            )
            lines: list[str] = []
            for block in soup.find_all(block_tags):
                if block.find_parent(block_tags):
                    continue
                text = block.get_text(" ", strip=True)
                if text:
                    lines.append(text)

            if lines:
                return lines
            return [line.strip() for line in soup.get_text("\n").splitlines() if line.strip()]

        if target_to == 1 or target_from == 0:
            to_lines = diff_lines(rev_to.content, rev_to.content_format)
            added_lines = [
                PageRevisionDiffLine(
                    operation="add",
                    new_line_number=idx + 1,
                    new_text=line,
                    new_segments=[PageRevisionDiffSegment(operation="add", text=line)],
                )
                for idx, line in enumerate(to_lines)
            ]
            chunks = (
                [PageRevisionDiffChunk(operation="add", text="\n".join(to_lines))]
                if to_lines
                else []
            )
            return PageRevisionDiffRead(
                from_version=0,
                to_version=rev_to.version,
                title_changed=False,
                from_title="",
                to_title=rev_to.title,
                chunks=chunks,
                added_count=len(to_lines),
                deleted_count=0,
                lines=added_lines,
            )

        rev_from = next((r for r in revisions if r.version == target_from), None)
        if rev_from is None:
            rev_from = revisions[-1]

        from_lines = diff_lines(rev_from.content, rev_from.content_format)
        to_lines = diff_lines(rev_to.content, rev_to.content_format)

        # Comparing is quadratic at worst and holds up every other request while it
        # runs, so past these sizes the result gets coarser instead of slower.
        opcodes = (
            difflib.SequenceMatcher(None, from_lines, to_lines).get_opcodes()
            if max(len(from_lines), len(to_lines)) <= MAX_DIFF_LINES
            else [("replace", 0, len(from_lines), 0, len(to_lines))]
        )
        char_budget = MAX_DIFF_CHARS
        chunks: list[PageRevisionDiffChunk] = []
        lines: list[PageRevisionDiffLine] = []
        added_count = 0
        deleted_count = 0

        def char_segments(
            old_text: str, new_text: str
        ) -> tuple[list[PageRevisionDiffSegment], list[PageRevisionDiffSegment]]:
            old_segments: list[PageRevisionDiffSegment] = []
            new_segments: list[PageRevisionDiffSegment] = []
            nonlocal char_budget
            size = len(old_text) + len(new_text)
            if size > MAX_DIFF_LINE_CHARS or size > char_budget:
                return (
                    [PageRevisionDiffSegment(operation="delete", text=old_text)],
                    [PageRevisionDiffSegment(operation="add", text=new_text)],
                )
            char_budget -= size
            char_matcher = difflib.SequenceMatcher(None, old_text, new_text)
            for char_tag, old_start, old_end, new_start, new_end in char_matcher.get_opcodes():
                if char_tag == "equal":
                    old_segments.append(
                        PageRevisionDiffSegment(operation="equal", text=old_text[old_start:old_end])
                    )
                    new_segments.append(
                        PageRevisionDiffSegment(operation="equal", text=new_text[new_start:new_end])
                    )
                elif char_tag in {"delete", "replace"}:
                    if old_start != old_end:
                        old_segments.append(
                            PageRevisionDiffSegment(
                                operation="delete", text=old_text[old_start:old_end]
                            )
                        )
                    if new_start != new_end:
                        new_segments.append(
                            PageRevisionDiffSegment(
                                operation="add", text=new_text[new_start:new_end]
                            )
                        )
                elif char_tag == "insert" and new_start != new_end:
                    new_segments.append(
                        PageRevisionDiffSegment(operation="add", text=new_text[new_start:new_end])
                    )
            return old_segments, new_segments

        for tag, i1, i2, j1, j2 in opcodes:
            if tag == "equal":
                text = "\n".join(from_lines[i1:i2])
                if text:
                    chunks.append(PageRevisionDiffChunk(operation="equal", text=text))
                for offset, line_text in enumerate(from_lines[i1:i2]):
                    lines.append(
                        PageRevisionDiffLine(
                            operation="equal",
                            old_line_number=i1 + offset + 1,
                            new_line_number=j1 + offset + 1,
                            old_text=line_text,
                            new_text=line_text,
                            old_segments=[
                                PageRevisionDiffSegment(operation="equal", text=line_text)
                            ],
                            new_segments=[
                                PageRevisionDiffSegment(operation="equal", text=line_text)
                            ],
                        )
                    )
            elif tag == "replace":
                deleted_text = "\n".join(from_lines[i1:i2])
                added_text = "\n".join(to_lines[j1:j2])
                if deleted_text:
                    deleted_count += i2 - i1
                    chunks.append(PageRevisionDiffChunk(operation="delete", text=deleted_text))
                if added_text:
                    added_count += j2 - j1
                    chunks.append(PageRevisionDiffChunk(operation="add", text=added_text))
                pair_count = min(i2 - i1, j2 - j1)
                for offset in range(pair_count):
                    old_text = from_lines[i1 + offset]
                    new_text = to_lines[j1 + offset]
                    old_segments, new_segments = char_segments(old_text, new_text)
                    lines.append(
                        PageRevisionDiffLine(
                            operation="replace",
                            old_line_number=i1 + offset + 1,
                            new_line_number=j1 + offset + 1,
                            old_text=old_text,
                            new_text=new_text,
                            old_segments=old_segments,
                            new_segments=new_segments,
                        )
                    )
                for offset in range(pair_count, i2 - i1):
                    old_text = from_lines[i1 + offset]
                    lines.append(
                        PageRevisionDiffLine(
                            operation="delete",
                            old_line_number=i1 + offset + 1,
                            old_text=old_text,
                            old_segments=[
                                PageRevisionDiffSegment(operation="delete", text=old_text)
                            ],
                        )
                    )
                for offset in range(pair_count, j2 - j1):
                    new_text = to_lines[j1 + offset]
                    lines.append(
                        PageRevisionDiffLine(
                            operation="add",
                            new_line_number=j1 + offset + 1,
                            new_text=new_text,
                            new_segments=[PageRevisionDiffSegment(operation="add", text=new_text)],
                        )
                    )
            elif tag == "delete":
                deleted_text = "\n".join(from_lines[i1:i2])
                if deleted_text:
                    deleted_count += i2 - i1
                    chunks.append(PageRevisionDiffChunk(operation="delete", text=deleted_text))
                for offset, line_text in enumerate(from_lines[i1:i2]):
                    lines.append(
                        PageRevisionDiffLine(
                            operation="delete",
                            old_line_number=i1 + offset + 1,
                            old_text=line_text,
                            old_segments=[
                                PageRevisionDiffSegment(operation="delete", text=line_text)
                            ],
                        )
                    )
            elif tag == "insert":
                added_text = "\n".join(to_lines[j1:j2])
                if added_text:
                    added_count += j2 - j1
                    chunks.append(PageRevisionDiffChunk(operation="add", text=added_text))
                for offset, line_text in enumerate(to_lines[j1:j2]):
                    lines.append(
                        PageRevisionDiffLine(
                            operation="add",
                            new_line_number=j1 + offset + 1,
                            new_text=line_text,
                            new_segments=[PageRevisionDiffSegment(operation="add", text=line_text)],
                        )
                    )

        return PageRevisionDiffRead(
            from_version=rev_from.version,
            to_version=rev_to.version,
            title_changed=rev_from.title != rev_to.title,
            from_title=rev_from.title,
            to_title=rev_to.title,
            chunks=chunks,
            added_count=added_count,
            deleted_count=deleted_count,
            lines=lines,
        )

    async def restore_revision(
        self, space: Space, page: WikiPage, version: int, user: User
    ) -> WikiPage:
        await self.require_page_editor(page, user)
        rev = await self.revisions.get_by_version(page.id, version)
        if rev is None:
            raise NotFoundError(f"Revision version {version} not found.")

        page.title = rev.title
        page.content = rev.content
        page.content_format = rev.content_format
        page.updated_by_id = user.id
        await self.session.flush()
        await self.session.refresh(page)

        await self.snapshot_revision(page, user, f"Restored version {version}")
        await collab_hub.reset_room(
            page.id,
            reason="restored",
            actor_name=(user.full_name or "").strip() or user.username,
            session=self.session,
        )
        logger.info(
            "page_restored", space_key=space.key, slug=page.slug, version=version, by=user.username
        )
        return page

    async def move(self, space: Space, page: WikiPage, payload: PageMove, user: User) -> WikiPage:
        await self.require_page_move(space, page, user)
        destination = await self.spaces.get_by_key(payload.destination_space_key)
        if destination.status is not SpaceStatus.active:
            raise BadRequestError("Pages can only be moved to an active space.")
        await self.require_editor(destination, user)

        source_pages = await self.pages.list_all_for_space(space.id)
        children_by_parent: dict[uuid.UUID, list[WikiPage]] = {}
        for candidate in source_pages:
            if candidate.parent_id is not None:
                children_by_parent.setdefault(candidate.parent_id, []).append(candidate)

        subtree: list[WikiPage] = []
        pending = [page]
        seen: set[uuid.UUID] = set()
        while pending:
            candidate = pending.pop()
            if candidate.id in seen:
                continue
            seen.add(candidate.id)
            subtree.append(candidate)
            pending.extend(children_by_parent.get(candidate.id, []))

        if destination.id != space.id:
            # The whole branch goes along, and the destination's admins can read all
            # of it - so moving is only for someone who may already edit every page.
            for candidate in subtree:
                if not await self.spaces.permissions.can_edit_page(candidate, user):
                    raise PermissionDeniedError(
                        "You need edit access to every page under this one to move it to "
                        "another space."
                    )

        if payload.parent_id is not None:
            parent = await self.pages.get(payload.parent_id)
            if parent is None or parent.space_id != destination.id:
                raise NotFoundError("Destination parent page not found.")
            if not await self.spaces.permissions.can_view_page(parent, user):
                raise NotFoundError("Destination parent page not found.")
            if parent.id in seen:
                raise BadRequestError("A page cannot be moved into itself or one of its children.")

        destination_pages = await self.pages.list_all_for_space(destination.id)
        occupied_slugs = {
            candidate.slug for candidate in destination_pages if candidate.id not in seen
        }
        for candidate in subtree:
            candidate.space_id = destination.id
            candidate.updated_by_id = user.id
            candidate.slug = self.unique_slug_from_occupied(candidate.slug, occupied_slugs)
            occupied_slugs.add(candidate.slug)
        page.parent_id = payload.parent_id

        await self.session.flush()
        await self.session.refresh(page)
        logger.info(
            "page_moved",
            source_space_key=space.key,
            destination_space_key=destination.key,
            slug=page.slug,
            descendants=len(subtree) - 1,
            by=user.username,
        )
        return page

    async def can_trash(self, space: Space, page: WikiPage, user: User) -> bool:
        """Delete, or Delete own on a page this person created: who may bin a page, and
        who may see it in the Trash and bring it back."""
        permissions = await self.spaces.permissions.effective_permissions(space, user)
        return Permission.delete in permissions or (
            Permission.delete_own in permissions and page.created_by_id == user.id
        )

    async def trash(self, space: Space, page: WikiPage, user: User) -> PageTrashResult:
        """Move one page to the space's Trash, moving its direct child pages up.

        Moving children to the deleted page's parent avoids taking a branch of
        documentation with it when an editor only meant to remove one page. Root
        children remain root pages. The page keeps its revisions, comments and
        attachments, and can be restored until it is purged.
        """
        if not await self.spaces.permissions.can_view_page(page, user):
            raise PermissionDeniedError("You do not have access to this page.")
        if not await self.can_trash(space, page, user):
            raise PermissionDeniedError("You need Delete or Delete Own permission in this space.")
        children = await self.pages.list_children(page.id)
        for child in children:
            await self.spaces.permissions.keep_access_when_detached(child)
            child.parent_id = page.parent_id
            child.updated_by_id = user.id

        moved_children = len(children)
        page.deleted_at = datetime.now(UTC)
        page.deleted_by_id = user.id
        await self.session.flush()
        logger.info(
            "page_trashed",
            space_key=space.key,
            slug=page.slug,
            moved_children=moved_children,
            by=user.username,
        )
        return PageTrashResult(id=page.id, title=page.title, moved_children=moved_children)

    async def trash_retention_days(self) -> int:
        """How long a deleted page stays in the Trash: the administrators' setting."""
        return (await SiteSettingsService(self.session).get_effective()).trash_retention_days

    async def list_trash(self, space: Space, user: User) -> TrashListRead:
        await self.spaces.require_view(space, user)
        permissions = await self.spaces.permissions.effective_permissions(space, user)
        retention = await self.trash_retention_days()
        items: list[TrashedPageRead] = []
        for page in await self.pages.list_trashed(space.id):
            if not await self.can_trash(space, page, user):
                continue
            if not await self.spaces.permissions.can_view_page(page, user):
                continue
            parent = await self.pages.get(page.parent_id) if page.parent_id else None
            items.append(
                TrashedPageRead(
                    id=page.id,
                    title=page.title,
                    slug=page.slug,
                    deleted_at=page.deleted_at,  # type: ignore[arg-type]
                    purge_at=page.deleted_at + timedelta(days=retention),  # type: ignore[operator]
                    deleted_by_username=page.deleted_by.username if page.deleted_by else None,
                    deleted_by_full_name=page.deleted_by.full_name if page.deleted_by else None,
                    parent_title=parent.title if parent else None,
                )
            )
        return TrashListRead(
            items=items,
            retention_days=retention,
            can_purge=Permission.admin in permissions,
        )

    async def _trashed_or_404(self, space: Space, page_id: uuid.UUID, user: User) -> WikiPage:
        page = await self.pages.get_trashed(space.id, page_id)
        if (
            page is None
            or not await self.spaces.permissions.can_view_page(page, user)
            or not await self.can_trash(space, page, user)
        ):
            raise NotFoundError("That page is not in this space's Trash.")
        return page

    async def preview_trashed(
        self, space: Space, page_id: uuid.UUID, user: User
    ) -> TrashedPageDetail:
        """A page in the Trash, content included, for whoever may restore it."""
        page = await self._trashed_or_404(space, page_id, user)
        retention = await self.trash_retention_days()
        parent = await self.pages.get(page.parent_id) if page.parent_id else None
        return TrashedPageDetail(
            id=page.id,
            title=page.title,
            slug=page.slug,
            deleted_at=page.deleted_at,  # type: ignore[arg-type]
            purge_at=page.deleted_at + timedelta(days=retention),  # type: ignore[operator]
            deleted_by_username=page.deleted_by.username if page.deleted_by else None,
            deleted_by_full_name=page.deleted_by.full_name if page.deleted_by else None,
            parent_title=parent.title if parent else None,
            content=page.content,
            content_format=page.content_format,  # type: ignore[arg-type]
        )

    async def restore(self, space: Space, page_id: uuid.UUID, user: User) -> PageRestoreResult:
        """Bring a page back from the Trash, under the page it was under if that is still there."""
        page = await self._trashed_or_404(space, page_id, user)
        parent = await self.pages.get(page.parent_id) if page.parent_id else None
        restored_to_parent = page.parent_id is None or parent is not None
        if parent is None:
            await self.spaces.permissions.keep_access_when_detached(page)
            page.parent_id = None
        page.deleted_at = None
        page.deleted_by_id = None
        page.updated_by_id = user.id
        await self.session.flush()
        logger.info("page_restored", space_key=space.key, slug=page.slug, by=user.username)
        return PageRestoreResult(
            id=page.id, title=page.title, slug=page.slug, restored_to_parent=restored_to_parent
        )

    async def _require_purge(self, space: Space, user: User) -> None:
        await self.spaces.permissions.require(space, user, Permission.admin)

    async def purge(self, space: Space, page_id: uuid.UUID, user: User) -> None:
        """Delete a page in the Trash for good - space admins only."""
        await self._require_purge(space, user)
        page = await self._trashed_or_404(space, page_id, user)
        await self._purge_pages([page])
        logger.info("page_purged", space_key=space.key, slug=page.slug, by=user.username)

    async def empty_trash(self, space: Space, user: User) -> int:
        await self._require_purge(space, user)
        pages = list(await self.pages.list_trashed(space.id))
        await self._purge_pages(pages)
        logger.info("trash_emptied", space_key=space.key, pages=len(pages), by=user.username)
        return len(pages)

    async def purge_expired(self) -> int:
        """Remove every page that has been in a Trash longer than the retention period."""
        cutoff = datetime.now(UTC) - timedelta(days=await self.trash_retention_days())
        pages = list(await self.pages.list_trashed_before(cutoff))
        await self._purge_pages(pages)
        if pages:
            logger.info("trash_purged_expired", pages=len(pages))
        return len(pages)

    async def _purge_pages(self, pages: Sequence[WikiPage]) -> None:
        # A page whose parent is purged keeps living: the parent link is cleared
        # (`ON DELETE SET NULL`), the same as deleting a page always did.
        for page in pages:
            for child in await self.pages.list_children_with_trash(page.id):
                await self.spaces.permissions.keep_access_when_detached(child)
            await self.pages.delete(page)
        await self.session.flush()

    async def unique_slug(self, space: Space, title: str) -> str:
        base = SLUG_CHARS.sub("-", title.strip().lower()).strip("-") or "page"
        slug = base[:240].strip("-") or "page"
        candidate = slug
        suffix = 2
        while await self.pages.slug_exists(space.id, candidate):
            candidate = f"{slug}-{suffix}"
            suffix += 1
        return candidate

    @staticmethod
    def unique_slug_from_occupied(slug: str, occupied: set[str]) -> str:
        candidate = slug
        suffix = 2
        while candidate in occupied:
            candidate = f"{slug[:240].strip('-') or 'page'}-{suffix}"
            suffix += 1
        return candidate

    async def list_recent_pages(self, user: User, *, limit: int = 50) -> list[PageRecentItem]:
        pages = await self.pages.list_recent_pages(limit=limit)
        pages = [page for page in pages if await self.spaces.permissions.can_view_page(page, user)]
        return await self._recent_items(pages)

    async def _recent_items(self, pages: Sequence[WikiPage]) -> list[PageRecentItem]:
        """Feed entries, each with how many versions its page has: one means the latest
        change created the page (an imported page keeps its original ``created_at``, so the
        dates cannot tell), and there is nothing earlier to compare it with."""
        counts = await self.revisions.count_by_pages([page.id for page in pages])
        return [self._recent_item(page, counts.get(page.id, 0)) for page in pages]

    @staticmethod
    def _recent_item(page: WikiPage, revision_count: int | None = None) -> PageRecentItem:
        author = page.updated_by or page.created_by
        username = author.username if author else "system"
        return PageRecentItem(
            id=page.id,
            title=page.title,
            slug=page.slug,
            space_key=page.space.key,
            space_name=page.space.name,
            created_at=page.created_at,
            updated_at=page.updated_at,
            user_username=username,
            user_full_name=author.full_name if author and author.full_name else username,
            user_avatar_url=author.avatar_url if author else None,
            revision_count=revision_count,
        )

    @staticmethod
    def _decode_activity_cursor(cursor: str, user_id: uuid.UUID) -> tuple[datetime, uuid.UUID]:
        try:
            encoded = cursor.encode("ascii")
            padding = b"=" * (-len(encoded) % 4)
            payload = json.loads(base64.urlsafe_b64decode(encoded + padding))
            if payload["user_id"] != str(user_id):
                raise ValueError("cursor belongs to another user")
            updated_at = datetime.fromisoformat(payload["updated_at"])
            page_id = uuid.UUID(payload["page_id"])
            if updated_at.tzinfo is None:
                raise ValueError("cursor timestamp must have a timezone")
            return updated_at, page_id
        except (
            KeyError,
            TypeError,
            ValueError,
            UnicodeError,
            binascii.Error,
            json.JSONDecodeError,
        ) as error:
            raise BadRequestError("The activity cursor is invalid.") from error

    @staticmethod
    def _encode_activity_cursor(page: WikiPage, user_id: uuid.UUID) -> str:
        payload = json.dumps(
            {
                "user_id": str(user_id),
                "updated_at": page.updated_at.isoformat(),
                "page_id": str(page.id),
            },
            separators=(",", ":"),
        ).encode("utf-8")
        return base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")

    async def list_user_activity(
        self,
        viewer: User,
        member: User,
        *,
        limit: int = 20,
        cursor: str | None = None,
    ) -> tuple[list[PageRecentItem], str | None]:
        """Return visible page updates by ``member`` using an opaque cursor."""
        before = self._decode_activity_cursor(cursor, member.id) if cursor else None
        visible: list[WikiPage] = []
        batch_size = max(limit + 1, 50)

        while True:
            pages = await self.pages.list_updated_by(
                member.id,
                limit=batch_size,
                before_updated_at=before[0] if before else None,
                before_id=before[1] if before else None,
            )
            if not pages:
                break

            for page in pages:
                if await self.spaces.permissions.can_view_page(page, viewer):
                    visible.append(page)
                    if len(visible) > limit:
                        last_returned = visible[limit - 1]
                        return (
                            await self._recent_items(visible[:limit]),
                            self._encode_activity_cursor(last_returned, member.id),
                        )

            if len(pages) < batch_size:
                break
            last_page = pages[-1]
            before = (last_page.updated_at, last_page.id)

        return await self._recent_items(visible), None
